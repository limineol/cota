import { Context, Effect, HashMap, Layer } from "effect";
import { PoolHues } from "#modules/quota/02-application/interfaces/pool-hues.ts";
import * as PoolHue from "#modules/quota/03-domain/pool-hue.ts";
import * as QuotaLogin from "#modules/quota/03-domain/quota-login.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";
import type * as Pool from "#shared/03-domain/pool.entity.ts";

export class RemovePoolHue extends Context.Service<
  RemovePoolHue,
  {
    /** Removes the owner's chosen hue for a configured pool so it returns to its automatic hue. */
    readonly execute: (
      pool: PoolId,
    ) => Effect.Effect<
      void,
      QuotaLogin.NoSuchPool | PoolHue.NoPoolHue | HubStoreUnavailable
    >;
  }
>()("@cota/hub/quota/RemovePoolHue") {}

export const layer = (
  pools: HashMap.HashMap<PoolId, Pool.Pool>,
): Layer.Layer<RemovePoolHue, never, PoolHues> =>
  Layer.effect(
    RemovePoolHue,
    Effect.gen(function* () {
      const store = yield* PoolHues;

      return RemovePoolHue.of({
        execute: Effect.fn("RemovePoolHue.execute")(function* (id: PoolId) {
          if (!HashMap.has(pools, id)) {
            return yield* new QuotaLogin.NoSuchPool({ pool: id });
          }
          if (!(yield* store.remove(id))) {
            return yield* new PoolHue.NoPoolHue({ pool: id });
          }
        }),
      });
    }),
  );
