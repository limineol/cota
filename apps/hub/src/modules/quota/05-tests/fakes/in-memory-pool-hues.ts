import { Context, Effect, Layer } from "effect";
import { PoolHues } from "#modules/quota/02-application/interfaces/pool-hues.ts";
import type { PoolHue } from "#modules/quota/03-domain/pool-hue.ts";
import { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";

/** The rows of the in-memory pool hues, and whether writes fail as a full disk's would. */
export class Rows extends Context.Service<
  Rows,
  { readonly rows: Map<PoolId, PoolHue>; writesFail: boolean }
>()("@cota/hub/quota/InMemoryPoolHues/Rows") {}

const full = () =>
  new HubStoreUnavailable({ detail: "database or disk is full" });

const overRows: Layer.Layer<PoolHues, never, Rows> = Layer.effect(
  PoolHues,
  Effect.gen(function* () {
    const held = yield* Rows;
    const { rows } = held;
    const written = <A>(write: () => A) =>
      held.writesFail ? Effect.fail(full()) : Effect.sync(write);
    return PoolHues.of({
      all: Effect.sync(() => new Map(rows)),
      set: (pool, hue) =>
        written(() => {
          rows.set(pool, hue);
        }),
      remove: (pool) => written(() => rows.delete(pool)),
    });
  }),
);

/** `PoolHues` in memory, as the SQLite adapter keeps them, over rows of its own. */
export const layer: Layer.Layer<PoolHues | Rows> = overRows.pipe(
  Layer.provideMerge(
    Layer.sync(Rows, () => Rows.of({ rows: new Map(), writesFail: false })),
  ),
);

/** `PoolHues` over rows that outlive it, as a store file outlives the hub. */
export const over = (rows: Rows["Service"]): Layer.Layer<PoolHues | Rows> =>
  overRows.pipe(Layer.provideMerge(Layer.succeed(Rows, rows)));
