import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "@effect/vitest";
import {
  Arbitrary,
  Effect,
  HashMap,
  Layer,
  Option,
  Result,
  Schema,
} from "effect";
import * as RemovePoolHue from "#modules/quota/02-application/commands/remove-pool-hue.command.ts";
import * as SetPoolHue from "#modules/quota/02-application/commands/set-pool-hue.command.ts";
import { PoolHues } from "#modules/quota/02-application/interfaces/pool-hues.ts";
import { PoolHue } from "#modules/quota/03-domain/pool-hue.ts";
import * as SqlitePoolHues from "#modules/quota/04-infrastructure/persistence/sqlite/sqlite-pool-hues.ts";
import * as InMemoryPoolHues from "#modules/quota/05-tests/fakes/in-memory-pool-hues.ts";
import * as QuotaLog from "#modules/quota/05-tests/quota-log.ts";
import { PoolId } from "#shared/03-domain/ids.ts";
import * as HubStore from "#shared/04-infrastructure/hub-store/hub-store.ts";

const scratch = mkdtempSync(join(tmpdir(), "cota-pool-hues-laws-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let stores = 0;
const freshPath = () => {
  stores += 1;
  return join(scratch, `${stores}.sqlite`);
};

const pools = HashMap.fromIterable(
  QuotaLog.pools.map((pool) => [pool.id, pool] as const),
);
const known = QuotaLog.pools.map(({ id }) => id);
const knownIds = new Set<string>(known);
const poolNames = [...known, "unknown"] as const;

const Op = Schema.Union([
  Schema.TaggedStruct("Set", {
    pool: Schema.Literals(poolNames),
    hue: PoolHue,
  }),
  Schema.TaggedStruct("Remove", {
    pool: Schema.Literals(poolNames),
  }),
]);
type Op = typeof Op.Type;

const sequences = Arbitrary.array(Arbitrary.schema(Op), { maxLength: 30 });

const overStore = (store: Layer.Layer<PoolHues>) =>
  Layer.mergeAll(SetPoolHue.layer(pools), RemovePoolHue.layer(pools)).pipe(
    Layer.provideMerge(store),
  );

const inMemory = () => overStore(InMemoryPoolHues.layer);

const inSqlite = (path: string) =>
  overStore(
    SqlitePoolHues.layer.pipe(
      Layer.provide(HubStore.layer({ path, steps: SqlitePoolHues.steps })),
      Layer.orDie,
    ),
  );

const run = (ops: ReadonlyArray<Op>) =>
  Effect.gen(function* () {
    const set = yield* SetPoolHue.SetPoolHue;
    const remove = yield* RemovePoolHue.RemovePoolHue;
    const store = yield* PoolHues;
    const outcomes: Array<string> = [];
    for (const op of ops) {
      const id = PoolId.make(op.pool);
      if (op._tag === "Set") {
        const result = yield* Effect.result(set.execute(id, op.hue));
        outcomes.push(
          Result.isSuccess(result)
            ? `set:${result.success}`
            : result.failure._tag,
        );
      } else {
        const result = yield* Effect.result(remove.execute(id));
        outcomes.push(
          Result.isSuccess(result) ? "removed" : result.failure._tag,
        );
      }
    }
    const stored = [...(yield* store.all).entries()].sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    return { outcomes, stored };
  });

const expectedOf = (ops: ReadonlyArray<Op>) => {
  const held = new Map<string, PoolHue>();
  const outcomes: Array<string> = [];
  for (const op of ops) {
    if (!knownIds.has(op.pool)) {
      outcomes.push("NoSuchPool");
      continue;
    }
    if (op._tag === "Set") {
      held.set(op.pool, op.hue);
      outcomes.push(`set:${op.hue}`);
    } else if (held.delete(op.pool)) {
      outcomes.push("removed");
    } else {
      outcomes.push("NoPoolHue");
    }
  }
  const stored = [...held.entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return { outcomes, stored };
};

const runs = { arbitrary: { runs: 150 } };

describe("pool hues laws", () => {
  it.effect.prop(
    "after any sequence of sets and removals, every configured pool holds the hue last set or none when removed, and unknown pools are refused with nothing stored, in memory and in SQLite",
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

  it.effect(
    "replaces a pool's hue on a second set and leaves other pools' hues untouched, in memory and in SQLite",
    () =>
      Effect.gen(function* () {
        const [first, second] = known;
        if (first === undefined || second === undefined) {
          throw new Error("expected at least two configured pools");
        }
        const ops: ReadonlyArray<Op> = [
          { _tag: "Set", pool: first, hue: "1" },
          { _tag: "Set", pool: second, hue: "ink" },
          { _tag: "Set", pool: first, hue: "5" },
          { _tag: "Remove", pool: second },
          { _tag: "Set", pool: "unknown", hue: "2" },
        ];
        const memory = yield* run(ops).pipe(Effect.provide(inMemory()));
        const sqlite = yield* run(ops).pipe(
          Effect.provide(inSqlite(freshPath())),
        );
        const expected = {
          outcomes: ["set:1", "set:ink", "set:5", "removed", "NoSuchPool"],
          stored: [[first, "5"]],
        };
        expect([memory, sqlite]).toEqual([expected, expected]);
      }),
  );

  it.effect("surfaces HubStoreUnavailable when the store refuses writes", () =>
    Effect.gen(function* () {
      const rows = InMemoryPoolHues.Rows.of({
        rows: new Map(),
        writesFail: true,
      });
      const layer = overStore(InMemoryPoolHues.over(rows));
      const pool = Option.getOrThrow(Option.fromNullishOr(known[0]));
      const result = yield* Effect.gen(function* () {
        const set = yield* SetPoolHue.SetPoolHue;
        return yield* Effect.result(set.execute(pool, "2"));
      }).pipe(Effect.provide(layer));
      expect(Result.isFailure(result) && result.failure._tag).toBe(
        "HubStoreUnavailable",
      );
    }),
  );
});
