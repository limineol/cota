import { Effect, Layer } from "effect";
import { LocalQuota } from "#02-application/interfaces/local-quota.ts";
import type { ObservedQuotaSnapshot } from "#03-domain/antigravity-quota.ts";
import type { ReportedFolder } from "#03-domain/configuration.ts";

/** A `LocalQuota` returning the snapshots given (none by default) without probing the host. */
export const make = (
  read: (
    folders: ReadonlyArray<ReportedFolder>,
  ) => ReadonlyArray<ObservedQuotaSnapshot> = () => [],
): Layer.Layer<LocalQuota> =>
  Layer.succeed(
    LocalQuota,
    LocalQuota.of({
      readAntigravity: (folders) => Effect.sync(() => read(folders)),
    }),
  );

export const none: Layer.Layer<LocalQuota> = make();
