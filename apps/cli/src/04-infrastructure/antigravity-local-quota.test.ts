import { afterAll, describe, expect, it } from "@effect/vitest";
import { DateTime, Effect } from "effect";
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

const legacyRpc = Bun.serve({
  port: 0,
  fetch: (request) => {
    if (request.headers.get("x-codeium-csrf-token") !== "tok-legacy") {
      return new Response(null, { status: 403 });
    }
    const path = new URL(request.url).pathname;
    if (path === statusPath) {
      return Response.json({
        userStatus: {
          userTier: { name: "Google AI Pro" },
          cascadeModelConfigData: {
            clientModelConfigs: [
              {
                label: "Gemini 3 Pro",
                modelOrAlias: { model: "gemini-3-pro" },
                quotaInfo: {
                  remainingFraction: 0.55,
                  resetTime: "2026-12-14T12:00:00Z",
                },
              },
            ],
          },
        },
      });
    }
    return new Response(null, { status: 404 });
  },
});

afterAll(() => {
  primaryRpc.stop(true);
  legacyRpc.stop(true);
});

describe("AntigravityLocalQuota", () => {
  it.effect(
    "discovers matching Antigravity processes, reads RetrieveUserQuotaSummary + GetUserStatus, falls back to legacy configs with CSRF token, and skips unmatched folders",
    () =>
      Effect.gen(function* () {
        const at = DateTime.makeUnsafe("2026-12-10T00:00:00Z");
        yield* TestClock.setTime(DateTime.toEpochMillis(at));
        const primaryPort = primaryRpc.port ?? 0;
        const legacyPort = legacyRpc.port ?? 0;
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
                "/Applications/Antigravity.app/Contents/Resources/language_server_macos_arm --app_data_dir antigravity --csrf_token tok-legacy",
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
              [1002, [legacyPort]],
              [1003, [primaryPort]],
            ]),
        });

        const snapshots = yield* Effect.gen(function* () {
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

        expect(snapshots).toEqual([
          {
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
          },
          {
            pool: "gemini-ide",
            plan: "AI Pro",
            observedAt: "2026-12-10T00:00:00.000Z",
            windows: [
              {
                lengthMs: AntigravityQuota.sevenDaysMs,
                scope: "Gemini Pro",
                usedPercent: 45,
                resetsAt: "2026-12-14T12:00:00.000Z",
              },
            ],
          },
        ]);
      }),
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
