import { Effect, Layer } from "effect";
import { LocalQuota } from "#02-application/interfaces/local-quota.ts";
import type { QuotaRead } from "#03-domain/antigravity-quota.ts";
import type { ReportedFolder } from "#03-domain/configuration.ts";

/** A `LocalQuota` returning the reads given (none by default, as when no client runs) without probing the host. */
export const make = (
  read: (
    folders: ReadonlyArray<ReportedFolder>,
  ) => ReadonlyArray<QuotaRead> = () => [],
): Layer.Layer<LocalQuota> =>
  Layer.succeed(
    LocalQuota,
    LocalQuota.of({
      readAntigravity: (folders) => Effect.sync(() => read(folders)),
    }),
  );

export const none: Layer.Layer<LocalQuota> = make();
