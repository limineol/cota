import { Context, DateTime, Effect, HashMap, Layer } from "effect";
import { PoolHues } from "#modules/quota/02-application/interfaces/pool-hues.ts";
import type { PoolHue } from "#modules/quota/03-domain/pool-hue.ts";
import * as QuotaLogin from "#modules/quota/03-domain/quota-login.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";
import type * as Pool from "#shared/03-domain/pool.entity.ts";

export class SetPoolHue extends Context.Service<
  SetPoolHue,
  {
    /** Sets the owner's hue for a configured pool, replacing any it had. */
    readonly execute: (
      pool: PoolId,
      hue: PoolHue,
    ) => Effect.Effect<PoolHue, QuotaLogin.NoSuchPool | HubStoreUnavailable>;
  }
>()("@cota/hub/quota/SetPoolHue") {}

export const layer = (
  pools: HashMap.HashMap<PoolId, Pool.Pool>,
): Layer.Layer<SetPoolHue, never, PoolHues> =>
  Layer.effect(
    SetPoolHue,
    Effect.gen(function* () {
      const store = yield* PoolHues;

      return SetPoolHue.of({
        execute: Effect.fn("SetPoolHue.execute")(function* (
          id: PoolId,
          hue: PoolHue,
        ) {
          if (!HashMap.has(pools, id)) {
            return yield* new QuotaLogin.NoSuchPool({ pool: id });
          }
          const now = yield* DateTime.now;
          yield* store.set(id, hue, now);
          return hue;
        }),
      });
    }),
  );
