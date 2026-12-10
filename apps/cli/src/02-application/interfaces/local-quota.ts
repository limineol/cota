import { Context, type Effect } from "effect";
import type { ObservedQuotaSnapshot } from "#03-domain/antigravity-quota.ts";
import type { ReportedFolder } from "#03-domain/configuration.ts";

/**
 * Reads quota windows and plan locally from running observed clients without
 * touching OAuth tokens or files inside a data folder. Best-effort: returns
 * snapshots only for configured folders whose running client answered, and
 * never fails a run when a client is closed or unreachable.
 */
export class LocalQuota extends Context.Service<
  LocalQuota,
  {
    readonly readAntigravity: (
      folders: ReadonlyArray<ReportedFolder>,
    ) => Effect.Effect<ReadonlyArray<ObservedQuotaSnapshot>>;
  }
>()("@cota/cli/LocalQuota") {}
