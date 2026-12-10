import { Context, Effect, Layer } from "effect";
import { ReportedQuotas } from "#modules/quota/02-application/interfaces/reported-quotas.ts";
import * as ReportedQuota from "#modules/quota/03-domain/reported-quota.ts";
import { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";

/** The rows of the in-memory reported quota snapshots, and whether writes fail. */
export class Rows extends Context.Service<
  Rows,
  {
    readonly rows: Map<PoolId, ReportedQuota.ReportedQuota>;
    writesFail: boolean;
  }
>()("@cota/hub/quota/InMemoryReportedQuotas/Rows") {}

const full = () =>
  new HubStoreUnavailable({ detail: "database or disk is full" });

const overRows: Layer.Layer<ReportedQuotas, never, Rows> = Layer.effect(
  ReportedQuotas,
  Effect.gen(function* () {
    const held = yield* Rows;
    const { rows } = held;
    return ReportedQuotas.of({
      all: Effect.sync(() => new Map(rows)),
      keep: (snapshot) =>
        held.writesFail
          ? Effect.fail(full())
          : Effect.sync(() => {
              const existing = rows.get(snapshot.pool);
              if (
                existing !== undefined &&
                !ReportedQuota.replaces(snapshot, existing)
              ) {
                return false;
              }
              rows.set(snapshot.pool, snapshot);
              return true;
            }),
    });
  }),
);

/** `ReportedQuotas` in memory, as the SQLite adapter keeps them, over rows of its own. */
export const layer: Layer.Layer<ReportedQuotas | Rows> = overRows.pipe(
  Layer.provideMerge(
    Layer.sync(Rows, () => Rows.of({ rows: new Map(), writesFail: false })),
  ),
);

/** `ReportedQuotas` over rows that outlive it, as a store file outlives the hub. */
export const over = (
  rows: Rows["Service"],
): Layer.Layer<ReportedQuotas | Rows> =>
  overRows.pipe(Layer.provideMerge(Layer.succeed(Rows, rows)));
