import { Context, type Effect } from "effect";
import type { QuotaRead } from "#03-domain/antigravity-quota.ts";
import type { ReportedFolder } from "#03-domain/configuration.ts";

/**
 * Reads quota windows and plan locally from running observed clients without
 * touching OAuth tokens or files inside a data folder. Best-effort: returns
 * one read for each pool whose running client was asked, with no snapshot
 * when it failed, none for a pool whose client is closed, and never fails a
 * run.
 */
export class LocalQuota extends Context.Service<
  LocalQuota,
  {
    readonly readAntigravity: (
      folders: ReadonlyArray<ReportedFolder>,
    ) => Effect.Effect<ReadonlyArray<QuotaRead>>;
  }
>()("@cota/cli/LocalQuota") {}
