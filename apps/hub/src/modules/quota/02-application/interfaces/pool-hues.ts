import { Context, type DateTime, type Effect } from "effect";
import type { PoolHue } from "#modules/quota/03-domain/pool-hue.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";

/** Where the hub keeps the owner's chosen hue for each pool. */
export class PoolHues extends Context.Service<
  PoolHues,
  {
    readonly all: Effect.Effect<
      ReadonlyMap<PoolId, PoolHue>,
      HubStoreUnavailable
    >;
    readonly set: (
      pool: PoolId,
      hue: PoolHue,
      at: DateTime.Utc,
    ) => Effect.Effect<void, HubStoreUnavailable>;
    readonly remove: (
      pool: PoolId,
    ) => Effect.Effect<boolean, HubStoreUnavailable>;
  }
>()("@cota/hub/quota/PoolHues") {}
