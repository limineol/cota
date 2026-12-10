import { DateTime, Effect, Layer, Schema } from "effect";
import { PoolHues } from "#modules/quota/02-application/interfaces/pool-hues.ts";
import { PoolHue } from "#modules/quota/03-domain/pool-hue.ts";
import { PoolId } from "#shared/03-domain/ids.ts";
import {
  HubStore,
  type Step,
} from "#shared/04-infrastructure/hub-store/hub-store.ts";

export const steps: ReadonlyArray<Step> = [
  {
    name: "quota/0002-pool-hues",
    sql: `CREATE TABLE pool_hues (
  pool TEXT PRIMARY KEY,
  hue TEXT NOT NULL,
  set_at TEXT NOT NULL
)`,
  },
];

const Row = Schema.Struct({
  pool: PoolId,
  hue: PoolHue,
});

const decodeRow = Schema.decodeUnknownSync(Row);

/** Owner-chosen pool hues in the hub store's `pool_hues` table (`docs/specs/hub-store/spec.md`). */
export const layer: Layer.Layer<PoolHues, never, HubStore> = Layer.effect(
  PoolHues,
  Effect.gen(function* () {
    const store = yield* HubStore;
    return PoolHues.of({
      all: store.use((database) => {
        const rows = database
          .query("SELECT pool, hue FROM pool_hues ORDER BY pool")
          .all()
          .map((row) => decodeRow(row));
        return new Map(rows.map((row) => [row.pool, row.hue]));
      }),
      set: (pool, hue, at) =>
        store.use((database) => {
          database
            .query(
              "INSERT OR REPLACE INTO pool_hues (pool, hue, set_at) VALUES (?, ?, ?)",
            )
            .run(pool, hue, DateTime.formatIso(at));
        }),
      remove: (pool) =>
        store.use(
          (database) =>
            database.query("DELETE FROM pool_hues WHERE pool = ?").run(pool)
              .changes > 0,
        ),
    });
  }),
);
