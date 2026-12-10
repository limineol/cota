import { Context, DateTime, Effect, HashMap, Layer, type Option } from "effect";
import { ReportedQuotas } from "#modules/quota/02-application/interfaces/reported-quotas.ts";
import * as QuotaLogin from "#modules/quota/03-domain/quota-login.ts";
import * as ReportedQuota from "#modules/quota/03-domain/reported-quota.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";
import type * as Pool from "#shared/03-domain/pool.entity.ts";

export interface ReportQuotaCommand {
  readonly pool: PoolId;
  readonly plan: Option.Option<string>;
  readonly observedAt: DateTime.Utc;
  readonly windows: ReadonlyArray<ReportedQuota.GivenWindow>;
  readonly reportedBy: string;
  readonly machine: string;
}

export interface ReportQuotaOutcome {
  readonly pool: PoolId;
  readonly kept: boolean;
  readonly windows: number;
}

export class ReportQuota extends Context.Service<
  ReportQuota,
  {
    /**
     * Records a quota snapshot reported by a machine for an observed pool,
     * keeping it when its `observedAt` is at least as recent as the stored one.
     */
    readonly execute: (
      input: ReportQuotaCommand,
    ) => Effect.Effect<
      ReportQuotaOutcome,
      | QuotaLogin.NoSuchPool
      | ReportedQuota.PoolNotObserved
      | ReportedQuota.ReportedQuotaRefused
      | HubStoreUnavailable
    >;
  }
>()("@cota/hub/quota/ReportQuota") {}

export const layer = (
  pools: HashMap.HashMap<PoolId, Pool.Pool>,
): Layer.Layer<ReportQuota, never, ReportedQuotas> =>
  Layer.effect(
    ReportQuota,
    Effect.gen(function* () {
      const store = yield* ReportedQuotas;

      return ReportQuota.of({
        execute: Effect.fn("ReportQuota.execute")(function* (
          input: ReportQuotaCommand,
        ) {
          const found = HashMap.get(pools, input.pool);
          if (found._tag === "None") {
            return yield* new QuotaLogin.NoSuchPool({ pool: input.pool });
          }
          if (found.value.kind !== "observed") {
            return yield* new ReportedQuota.PoolNotObserved({
              pool: input.pool,
              kind: found.value.kind,
            });
          }
          const now = yield* DateTime.now;
          if (!ReportedQuota.isWithinClockSkew(input.observedAt, now)) {
            return yield* new ReportedQuota.ReportedQuotaRefused({
              detail:
                "observedAt is more than 5 minutes ahead of the hub's clock.",
            });
          }
          const windows = ReportedQuota.windowsOf(
            input.windows,
            input.observedAt,
          );
          const snapshot: ReportedQuota.ReportedQuota = {
            pool: input.pool,
            plan: ReportedQuota.planOf(input.plan),
            windows,
            observedAt: input.observedAt,
            reportedAt: now,
            reportedBy: input.reportedBy,
            machine: ReportedQuota.machineOf(input.machine),
          };
          const kept = yield* store.keep(snapshot);
          return { pool: input.pool, kept, windows: windows.length };
        }),
      });
    }),
  );
