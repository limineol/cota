import { Context, type Effect } from "effect";
import type { ReportedQuota } from "#modules/quota/03-domain/reported-quota.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";

/** Where the hub keeps the latest reported quota snapshot per observed pool. */
export class ReportedQuotas extends Context.Service<
  ReportedQuotas,
  {
    readonly all: Effect.Effect<
      ReadonlyMap<PoolId, ReportedQuota>,
      HubStoreUnavailable
    >;
    /**
     * Stores `snapshot` for its pool when no row exists or `snapshot.observedAt`
     * is at least as recent as the stored row's; returns `true` when kept and
     * `false` when an even newer snapshot was already stored.
     */
    readonly keep: (
      snapshot: ReportedQuota,
    ) => Effect.Effect<boolean, HubStoreUnavailable>;
  }
>()("@cota/hub/quota/ReportedQuotas") {}
