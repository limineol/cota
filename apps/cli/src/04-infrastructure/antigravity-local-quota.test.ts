import { afterAll, describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Option } from "effect";
import { TestClock } from "effect/testing";
import { LocalQuota } from "#02-application/interfaces/local-quota.ts";
import * as AntigravityQuota from "#03-domain/antigravity-quota.ts";
import * as AntigravityLocalQuota from "./antigravity-local-quota.ts";

const summaryPath =
  "/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary";
const statusPath =
  "/exa.language_server_pb.LanguageServerService/GetUserStatus";

const primaryRpc = Bun.serve({
  port: 0,
  fetch: (request) => {
    const path = new URL(request.url).pathname;
    if (path === summaryPath) {
      return Response.json({
        groups: [
          {
            displayName: "Gemini Models",
            buckets: [
              {
                window: "5h",
                remainingFraction: 0.82,
                resetTime: "2026-12-10T05:00:00Z",
              },
              {
                window: "weekly",
                remainingFraction: 0.91,
                resetTime: "2026-12-15T00:00:00Z",
              },
            ],
          },
          {
            displayName: "Claude and GPT models",
            buckets: [
              {
                window: "5h",
                remainingFraction: 0.6,
                resetTime: "2026-12-10T03:00:00Z",
              },
            ],
          },
        ],
      });
    }
    if (path === statusPath) {
      return Response.json({
        userStatus: {
          userTier: { description: "Google AI Ultra", name: "Google AI Ultra" },
        },
      });
    }
    return new Response(null, { status: 404 });
  },
});

const ideRpc = Bun.serve({
  port: 0,
  fetch: (request) => {
    if (request.headers.get("x-codeium-csrf-token") !== "tok-ide") {
      return new Response(null, { status: 403 });
    }
    const path = new URL(request.url).pathname;
    if (path === summaryPath) {
      return Response.json({
        groups: [
          {
            displayName: "Gemini Models",
            buckets: [{ window: "weekly", remainingFraction: 0.55 }],
          },
        ],
      });
    }
    if (path === statusPath) {
      return Response.json({
        userStatus: { userTier: { name: "Google AI Pro" } },
      });
    }
    return new Response(null, { status: 404 });
  },
});

/** A server whose `GetUserStatus` answers models' 5-hour figures while its quota summary answers the status its CSRF token names. */
const failingRpc = Bun.serve({
  port: 0,
  fetch: (request) =>
    new URL(request.url).pathname === statusPath
      ? Response.json({
          userStatus: {
            userTier: { name: "Google AI Pro" },
            cascadeModelConfigData: {
              clientModelConfigs: [
                {
                  label: "Gemini 3 Pro",
                  modelOrAlias: { model: "gemini-3-pro" },
                  quotaInfo: {
                    remainingFraction: 0.3,
                    resetTime: "2026-12-10T04:00:00Z",
                  },
                },
              ],
            },
          },
        })
      : new Response(null, {
          status: Number(request.headers.get("x-codeium-csrf-token")),
        }),
});

afterAll(() => {
  primaryRpc.stop(true);
  ideRpc.stop(true);
  failingRpc.stop(true);
});

describe("AntigravityLocalQuota", () => {
  it.effect(
    "reads the quota summary and plan of each folder's running client, with its CSRF token, and gives nothing for a folder whose client is closed",
    () =>
      Effect.gen(function* () {
        const at = DateTime.makeUnsafe("2026-12-10T00:00:00Z");
        yield* TestClock.setTime(DateTime.toEpochMillis(at));
        const primaryPort = primaryRpc.port ?? 0;
        const idePort = ideRpc.port ?? 0;
        const layer = AntigravityLocalQuota.layerOf({
          home: () => "/Users/alex",
          canonicalPath: async (path) => path,
          listProcesses: async () => [
            {
              pid: 1001,
              commandLine:
                "/opt/bin/agy acp --gemini-dir /Users/alex/.t3/p1 --app-data-dir antigravity-acp",
            },
            {
              pid: 1002,
              commandLine:
                "/Applications/Antigravity.app/Contents/Resources/language_server_macos_arm --app_data_dir antigravity --csrf_token tok-ide",
            },
            {
              pid: 1003,
              commandLine:
                "/opt/bin/agy acp --gemini-dir /Users/alex/.t3/other --app-data-dir antigravity-acp",
            },
          ],
          listeningPorts: async () =>
            new Map([
              [1001, [primaryPort]],
              [1002, [idePort]],
              [1003, [primaryPort]],
            ]),
        });

        const reads = yield* Effect.gen(function* () {
          const local = yield* LocalQuota;
          return yield* local.readAntigravity([
            {
              folder: "/Users/alex/.t3/p1/antigravity-acp",
              pool: "gemini",
            },
            {
              folder: "/Users/alex/.gemini/antigravity",
              pool: "gemini-ide",
            },
            {
              folder: "/Users/alex/.t3/closed/antigravity-acp",
              pool: "gemini-closed",
            },
          ]);
        }).pipe(Effect.provide(layer));

        expect(reads).toEqual([
          {
            pool: "gemini",
            snapshot: Option.some({
              pool: "gemini",
              plan: "AI Ultra",
              observedAt: "2026-12-10T00:00:00.000Z",
              windows: [
                {
                  lengthMs: AntigravityQuota.fiveHoursMs,
                  scope: "Gemini",
                  usedPercent: 18,
                  resetsAt: "2026-12-10T05:00:00.000Z",
                },
                {
                  lengthMs: AntigravityQuota.sevenDaysMs,
                  scope: "Gemini",
                  usedPercent: 9,
                  resetsAt: "2026-12-15T00:00:00.000Z",
                },
                {
                  lengthMs: AntigravityQuota.fiveHoursMs,
                  scope: "Claude/GPT",
                  usedPercent: 40,
                  resetsAt: "2026-12-10T03:00:00.000Z",
                },
              ],
            }),
          },
          {
            pool: "gemini-ide",
            snapshot: Option.some({
              pool: "gemini-ide",
              plan: "AI Pro",
              observedAt: "2026-12-10T00:00:00.000Z",
              windows: [
                {
                  lengthMs: AntigravityQuota.sevenDaysMs,
                  scope: "Gemini",
                  usedPercent: 45,
                  resetsAt: null,
                },
              ],
            }),
          },
        ]);
      }),
  );

  it.effect.each([404, 429, 503])(
    "gives no windows when the quota summary answers %i, whatever the user status holds",
    (status) =>
      Effect.gen(function* () {
        const local = yield* LocalQuota;
        expect(
          yield* local.readAntigravity([
            { folder: "/Users/alex/.gemini/antigravity", pool: "gemini" },
          ]),
        ).toEqual([{ pool: "gemini", snapshot: Option.none() }]);
      }).pipe(
        Effect.provide(
          AntigravityLocalQuota.layerOf({
            home: () => "/Users/alex",
            canonicalPath: async (path) => path,
            listProcesses: async () => [
              {
                pid: 1001,
                commandLine: `/Applications/Antigravity.app/Contents/Resources/language_server_macos_arm --app_data_dir antigravity --csrf_token ${status}`,
              },
            ],
            listeningPorts: async () =>
              new Map([[1001, [failingRpc.port ?? 0]]]),
          }),
        ),
      ),
  );

  it("parses ps, lsof, and ss outputs accurately", () => {
    expect(
      AntigravityLocalQuota.parsePsOutput(
        "  123 /opt/bin/agy acp --gemini-dir /a\n  456 /usr/bin/sleep 10\n",
      ),
    ).toEqual([
      { pid: 123, commandLine: "/opt/bin/agy acp --gemini-dir /a" },
      { pid: 456, commandLine: "/usr/bin/sleep 10" },
    ]);

    const lsof = [
      "COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME",
      "agy     123 alex 10u IPv4 0x1 0t0 TCP 127.0.0.1:54321 (LISTEN)",
      "agy     123 alex 11u IPv6 0x2 0t0 TCP [::1]:54322 (LISTEN)",
      "agy     123 alex 12u IPv4 0x3 0t0 TCP 192.168.1.5:8080 (LISTEN)",
    ].join("\n");
    expect(AntigravityLocalQuota.parseLsofOutput(lsof)).toEqual(
      new Map([[123, [54321, 54322]]]),
    );

    const ss = [
      'LISTEN 0 128 127.0.0.1:55111 0.0.0.0:* users:(("agy",pid=123,fd=9))',
      'LISTEN 0 128 127.0.0.1:55222 0.0.0.0:* users:(("other",pid=999,fd=9))',
    ].join("\n");
    expect(AntigravityLocalQuota.parseSsOutput(ss, new Set([123]))).toEqual(
      new Map([[123, [55111]]]),
    );
  });
});
