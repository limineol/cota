import { describe, expect, it } from "@effect/vitest";
import { Arbitrary, Option, Schema } from "effect";
import * as AntigravityQuota from "./antigravity-quota.ts";

describe("Antigravity local quota parsing and matching", () => {
  it.prop(
    "usedPercentFromRemaining always clamps to 0..100 and is monotonically non-increasing in remainingFraction",
    {
      a: Arbitrary.schema(Schema.Finite),
      b: Arbitrary.schema(Schema.Finite),
    },
    ({ a, b }) => {
      const low = Math.min(a, b);
      const high = Math.max(a, b);
      const usedLow = AntigravityQuota.usedPercentFromRemaining(low);
      const usedHigh = AntigravityQuota.usedPercentFromRemaining(high);
      expect(usedLow).toBeGreaterThanOrEqual(0);
      expect(usedLow).toBeLessThanOrEqual(100);
      expect(usedHigh).toBeGreaterThanOrEqual(0);
      expect(usedHigh).toBeLessThanOrEqual(100);
      expect(usedLow).toBeGreaterThanOrEqual(usedHigh);
    },
    { arbitrary: { runs: 200 } },
  );

  it("parses agy acp CLI, default agy CLI, and IDE language_server command lines into their exact data folders", () => {
    const home = "/Users/alex";

    const acp = AntigravityQuota.parseAntigravityProcess(
      401,
      "/opt/bin/agy acp --gemini-dir /Users/alex/.t3/userdata/providers/antigravity/hash1 --app-data-dir antigravity-acp",
      home,
    );
    expect(acp).toEqual(
      Option.some({
        pid: 401,
        kind: "cli",
        dataFolder:
          "/Users/alex/.t3/userdata/providers/antigravity/hash1/antigravity-acp",
        csrfToken: Option.none(),
        hubPort: Option.none(),
        extensionPort: Option.none(),
        extensionCsrfToken: Option.none(),
      }),
    );

    const cliDefault = AntigravityQuota.parseAntigravityProcess(
      402,
      "/usr/local/bin/agy",
      home,
    );
    expect(Option.map(cliDefault, (p) => p.dataFolder)).toEqual(
      Option.some("/Users/alex/.gemini/antigravity-cli"),
    );

    const ide = AntigravityQuota.parseAntigravityProcess(
      403,
      "/Applications/Antigravity IDE.app/Contents/Resources/bin/language_server_macos_arm --app_data_dir antigravity-ide --csrf_token tok-123 --extension_server_port 51234",
      home,
    );
    expect(ide).toEqual(
      Option.some({
        pid: 403,
        kind: "language-server",
        dataFolder: "/Users/alex/.gemini/antigravity-ide",
        csrfToken: Option.some("tok-123"),
        hubPort: Option.none(),
        extensionPort: Option.some(51234),
        extensionCsrfToken: Option.none(),
      }),
    );

    const windowsIde = AntigravityQuota.parseAntigravityProcess(
      406,
      '"C:\\Program Files\\Antigravity\\bin\\language_server_windows_x64.exe" --app_data_dir antigravity --csrf_token tok-456',
      "C:\\Users\\alex",
    );
    expect(Option.map(windowsIde, (p) => p.dataFolder)).toEqual(
      Option.some("c:/users/alex/.gemini/antigravity"),
    );

    // Language server without a CSRF token is ignored.
    expect(
      AntigravityQuota.parseAntigravityProcess(
        404,
        "/Applications/Antigravity.app/Contents/Resources/language_server_macos_arm --app_data_dir antigravity",
        home,
      ),
    ).toEqual(Option.none());

    // Unrelated process mentioning antigravity in its arguments is ignored.
    expect(
      AntigravityQuota.parseAntigravityProcess(
        405,
        "/usr/bin/grep antigravity /tmp/log.txt",
        home,
      ),
    ).toEqual(Option.none());
  });

  it("matches each process strictly to the pool owning its data folder and never crosses accounts", () => {
    const p1 = Option.getOrThrow(
      AntigravityQuota.parseAntigravityProcess(
        101,
        "/opt/bin/agy acp --gemini-dir /home/u/work --app-data-dir antigravity-acp",
        "/home/u",
      ),
    );
    const p2 = Option.getOrThrow(
      AntigravityQuota.parseAntigravityProcess(
        102,
        "/opt/bin/agy acp --gemini-dir /home/u/other --app-data-dir antigravity-acp",
        "/home/u",
      ),
    );
    const p3 = Option.getOrThrow(
      AntigravityQuota.parseAntigravityProcess(
        103,
        "/opt/bin/agy acp --gemini-dir /home/u/unconfigured --app-data-dir antigravity-acp",
        "/home/u",
      ),
    );

    const matched = AntigravityQuota.matchProcessesToFolders(
      [p1, p2, p3],
      [
        {
          folder: "/home/u/work/antigravity-acp/",
          canonical: "/home/u/work/antigravity-acp",
          pool: "gemini-work",
        },
        {
          folder: "/home/u/link-other",
          canonical: "/home/u/other/antigravity-acp",
          pool: "gemini",
        },
      ],
    );

    expect(
      matched.map(({ pool, processes }) => ({
        pool,
        pids: processes.map(({ pid }) => pid),
      })),
    ).toEqual([
      { pool: "gemini-work", pids: [101] },
      { pool: "gemini", pids: [102] },
    ]);
  });

  it("parses RetrieveUserQuotaSummary groups, maps scopes and lengths, skips disabled or malformed buckets, and reads GetUserStatus plan", () => {
    const windows = AntigravityQuota.parseQuotaSummary({
      groups: [
        {
          displayName: "Gemini Models",
          buckets: [
            {
              bucketId: "gemini-5h",
              window: "5h",
              remainingFraction: 0.72,
              resetTime: "2026-12-10T04:00:00Z",
            },
            {
              bucketId: "gemini-weekly",
              window: "weekly",
              remainingFraction: 1,
            },
            {
              bucketId: "disabled-bucket",
              window: "5h",
              remainingFraction: 0.1,
              disabled: true,
            },
          ],
        },
        {
          displayName: "Claude and GPT models",
          buckets: [
            {
              bucketId: "cg-5h",
              window: "5h",
              remaining: { remainingFraction: 0.35 },
              resetTime: "2026-12-10T02:30:00Z",
            },
            {
              bucketId: "cg-unknown",
              window: "mystery",
              remainingFraction: 0.5,
            },
            {
              bucketId: "cg-missing-fraction",
              window: "weekly",
            },
          ],
        },
      ],
    });

    expect(windows).toEqual([
      {
        lengthMs: AntigravityQuota.fiveHoursMs,
        scope: "Gemini",
        usedPercent: 28,
        resetsAt: "2026-12-10T04:00:00.000Z",
      },
      {
        lengthMs: AntigravityQuota.sevenDaysMs,
        scope: "Gemini",
        usedPercent: 0,
        resetsAt: null,
      },
      {
        lengthMs: AntigravityQuota.fiveHoursMs,
        scope: "Claude/GPT",
        usedPercent: 65,
        resetsAt: "2026-12-10T02:30:00.000Z",
      },
    ]);

    expect(
      AntigravityQuota.parseUserStatusPlan({
        userStatus: {
          userTier: { description: "Google AI Ultra", name: "Google AI Ultra" },
        },
      }),
    ).toBe("AI Ultra");

    expect(AntigravityQuota.parseUserStatusPlan({})).toBeNull();
    expect(AntigravityQuota.parseQuotaSummary(null)).toEqual([]);
  });

  it("falls back to legacy GetUserStatus model configs and keeps the lowest remaining fraction per model group", () => {
    const windows = AntigravityQuota.parseLegacyUserStatusWindows({
      userStatus: {
        cascadeModelConfigData: {
          clientModelConfigs: [
            {
              label: "Gemini 3 Pro",
              modelOrAlias: { model: "gemini-3-pro" },
              quotaInfo: {
                remainingFraction: 0.8,
                resetTime: "2026-12-15T00:00:00Z",
              },
            },
            {
              label: "Gemini 3 Pro High",
              modelOrAlias: { model: "gemini-3-pro-high" },
              quotaInfo: {
                remainingFraction: 0.4,
                resetTime: "2026-12-14T00:00:00Z",
              },
            },
            {
              label: "Claude Sonnet",
              modelOrAlias: { model: "claude-sonnet" },
              quotaInfo: { remainingFraction: 0.9 },
            },
          ],
        },
      },
    });

    expect(windows).toEqual([
      {
        lengthMs: AntigravityQuota.sevenDaysMs,
        scope: "Gemini Pro",
        usedPercent: 60,
        resetsAt: "2026-12-14T00:00:00.000Z",
      },
      {
        lengthMs: AntigravityQuota.sevenDaysMs,
        scope: "Claude/GPT",
        usedPercent: 10,
        resetsAt: null,
      },
    ]);
  });
});
