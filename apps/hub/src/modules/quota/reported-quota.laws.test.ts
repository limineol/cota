import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "@effect/vitest";
import {
  Arbitrary,
  DateTime,
  Duration,
  Effect,
  HashMap,
  Layer,
  Option,
  Result,
  Schema,
} from "effect";
import { TestClock } from "effect/testing";
import * as ReportQuota from "#modules/quota/02-application/commands/report-quota.command.ts";
import { ReportedQuotas } from "#modules/quota/02-application/interfaces/reported-quotas.ts";
import type * as ReportedQuota from "#modules/quota/03-domain/reported-quota.ts";
import * as SqliteReportedQuota from "#modules/quota/04-infrastructure/persistence/sqlite/sqlite-reported-quota.ts";
import * as InMemoryReportedQuotas from "#modules/quota/05-tests/fakes/in-memory-reported-quotas.ts";
import { PoolId } from "#shared/03-domain/ids.ts";
import type * as Pool from "#shared/03-domain/pool.entity.ts";
import * as HubStore from "#shared/04-infrastructure/hub-store/hub-store.ts";

const scratch = mkdtempSync(join(tmpdir(), "cota-reported-quota-laws-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let stores = 0;
const freshPath = () => {
  stores += 1;
  return join(scratch, `${stores}.sqlite`);
};

const now = DateTime.makeUnsafe("2026-11-13T12:00:00Z");
const nowMs = DateTime.toEpochMillis(now);
const fiveHours = 5 * 3_600_000;
const sevenDays = 7 * 24 * 3_600_000;

const configuredPools: ReadonlyArray<Pool.Pool> = [
  {
    kind: "observed",
    id: PoolId.make("gemini"),
    provider: "google",
    prices: Option.none(),
    ownPrices: {},
  },
  {
    kind: "observed",
    id: PoolId.make("gemini-work"),
    provider: "google",
    prices: Option.none(),
    ownPrices: {},
  },
  {
    kind: "subscription",
    id: PoolId.make("claude"),
    protocol: "anthropic-messages",
    provider: "anthropic",
    baseUrl: "https://provider.example",
    keptLogin: Option.none(),
    fallback: Option.none(),
    prices: Option.none(),
    ownPrices: {},
  },
  {
    kind: "keyed",
    id: PoolId.make("console"),
    protocol: "anthropic-messages",
    provider: "anthropic",
    baseUrl: "https://provider.example",
    key: Option.none(),
    prices: Option.none(),
    ownPrices: {},
  },
];

const pools = HashMap.fromIterable(
  configuredPools.map((pool) => [pool.id, pool] as const),
);
const observedIds = new Set(["gemini", "gemini-work"]);
const forwardedIds = new Set(["claude", "console"]);

const PoolName = Schema.Literals([
  "gemini",
  "gemini-work",
  "claude",
  "console",
  "unknown",
]);

const Op = Schema.Struct({
  pool: PoolName,
  /** Offset in minutes from `now`: negative is past, >5 is beyond skew. */
  offsetMin: Schema.Int.check(Schema.isBetween({ minimum: -30, maximum: 10 })),
  plan: Schema.NullOr(Schema.Literals(["AI Ultra", "AI Pro", "  "])),
  used: Schema.Int.check(Schema.isBetween({ minimum: -10, maximum: 110 })),
  lengthMs: Schema.Literals([fiveHours, sevenDays]),
  scope: Schema.NullOr(Schema.Literals(["Gemini", "Claude/GPT"])),
  hasReset: Schema.Boolean,
  machine: Schema.Literals(["laptop", "desk"]),
});
type Op = typeof Op.Type;

const sequences = Arbitrary.array(Arbitrary.schema(Op), { maxLength: 25 });

const overStore = (store: Layer.Layer<ReportedQuotas>) =>
  ReportQuota.layer(pools).pipe(Layer.provideMerge(store));

const inMemory = () => overStore(InMemoryReportedQuotas.layer);

const inSqlite = (path: string) =>
  overStore(
    SqliteReportedQuota.layer.pipe(
      Layer.provide(HubStore.layer({ path, steps: SqliteReportedQuota.steps })),
      Layer.orDie,
    ),
  );

const summarize = (snapshot: ReportedQuota.ReportedQuota) => ({
  pool: snapshot.pool,
  plan: Option.getOrNull(snapshot.plan),
  observedAt: DateTime.formatIso(snapshot.observedAt),
  machine: snapshot.machine,
  windows: snapshot.windows.map((window) => ({
    lengthMs: Math.floor(Duration.toMillis(window.length)),
    scope: Option.getOrNull(window.scope),
    source: window.source,
    used: window.used,
    resetsAt:
      window.span === undefined ? null : DateTime.formatIso(window.span.reset),
  })),
});

const run = (ops: ReadonlyArray<Op>) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(nowMs);
    const command = yield* ReportQuota.ReportQuota;
    const store = yield* ReportedQuotas;
    const outcomes: Array<string> = [];
    for (const op of ops) {
      const observedAt = DateTime.makeUnsafe(nowMs + op.offsetMin * 60_000);
      const resetsAt = op.hasReset
        ? Option.some(DateTime.makeUnsafe(nowMs + op.lengthMs))
        : Option.none();
      const result = yield* Effect.result(
        command.execute({
          pool: PoolId.make(op.pool),
          plan: Option.fromNullOr(op.plan),
          observedAt,
          windows: [
            {
              lengthMs: op.lengthMs,
              scope: Option.fromNullOr(op.scope),
              usedPercent: op.used,
              resetsAt,
            },
          ],
          reportedBy: "clients",
          machine: op.machine,
        }),
      );
      outcomes.push(
        Result.isSuccess(result)
          ? `ok:${result.success.kept}:${result.success.windows}`
          : result.failure._tag,
      );
    }
    const stored = [...(yield* store.all).entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([pool, snapshot]) => [pool, summarize(snapshot)] as const);
    return { outcomes, stored };
  });

const expectedOf = (ops: ReadonlyArray<Op>) => {
  const held = new Map<
    string,
    {
      readonly observedMs: number;
      readonly summary: ReturnType<typeof summarize>;
    }
  >();
  const outcomes: Array<string> = [];
  for (const op of ops) {
    if (!observedIds.has(op.pool) && !forwardedIds.has(op.pool)) {
      outcomes.push("NoSuchPool");
      continue;
    }
    if (!observedIds.has(op.pool)) {
      outcomes.push("PoolNotObserved");
      continue;
    }
    if (op.offsetMin > 5) {
      outcomes.push("ReportedQuotaRefused");
      continue;
    }
    const observedMs = nowMs + op.offsetMin * 60_000;
    const existing = held.get(op.pool);
    const kept = existing === undefined || observedMs >= existing.observedMs;
    outcomes.push(`ok:${kept}:1`);
    if (kept) {
      const cleanPlan = op.plan?.trim() ?? "";
      held.set(op.pool, {
        observedMs,
        summary: {
          pool: PoolId.make(op.pool),
          plan: cleanPlan === "" ? null : cleanPlan,
          observedAt: DateTime.formatIso(DateTime.makeUnsafe(observedMs)),
          machine: op.machine,
          windows: [
            {
              lengthMs: op.lengthMs,
              scope: op.scope,
              source: "reported",
              used: Math.min(100, Math.max(0, op.used)),
              resetsAt: op.hasReset
                ? DateTime.formatIso(DateTime.makeUnsafe(nowMs + op.lengthMs))
                : null,
            },
          ],
        },
      });
    }
  }
  const stored = [...held.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([pool, { summary }]) => [pool, summary] as const);
  return { outcomes, stored };
};

const runs = { arbitrary: { runs: 120 } };

describe("reported quota laws", () => {
  it.effect.prop(
    "after any sequence of quota reports, each observed pool holds the snapshot with the greatest observedAt (latest on a tie), and non-observed, unknown or future-stamped reports store nothing, in memory and in SQLite",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        const expected = expectedOf(ops);
        const memory = yield* run(ops).pipe(Effect.provide(inMemory()));
        const sqlite = yield* run(ops).pipe(
          Effect.provide(inSqlite(freshPath())),
        );
        expect([memory, sqlite]).toEqual([expected, expected]);
      }),
    runs,
  );

  it.effect("surfaces HubStoreUnavailable when the store refuses writes", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(nowMs);
      const rows = InMemoryReportedQuotas.Rows.of({
        rows: new Map(),
        writesFail: true,
      });
      const layer = overStore(InMemoryReportedQuotas.over(rows));
      const result = yield* Effect.gen(function* () {
        const command = yield* ReportQuota.ReportQuota;
        return yield* Effect.result(
          command.execute({
            pool: PoolId.make("gemini"),
            plan: Option.some("AI Ultra"),
            observedAt: now,
            windows: [],
            reportedBy: "clients",
            machine: "laptop",
          }),
        );
      }).pipe(Effect.provide(layer));
      expect(Result.isFailure(result) && result.failure._tag).toBe(
        "HubStoreUnavailable",
      );
    }),
  );
});
