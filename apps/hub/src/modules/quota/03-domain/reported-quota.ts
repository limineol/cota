import { DateTime, Duration, Option, Schema } from "effect";
import * as Quota from "#modules/quota/03-domain/quota.ts";
import type { PoolId } from "#shared/03-domain/ids.ts";
import { cut } from "#shared/03-domain/text.ts";

/** How far ahead of the hub's clock a reported observation may be stamped. */
export const maxClockSkew = Duration.minutes(5);

export const maxWindows = 32;
export const longestPlan = 120;
export const longestScope = 120;
export const longestMachine = 200;

/** A single window a machine reports for an observed pool. */
export interface GivenWindow {
  readonly lengthMs: number;
  readonly scope: Option.Option<string>;
  readonly usedPercent: number;
  readonly resetsAt: Option.Option<DateTime.Utc>;
}

/** A quota snapshot a machine reported for an observed pool. */
export interface ReportedQuota {
  readonly pool: PoolId;
  readonly plan: Option.Option<string>;
  readonly windows: ReadonlyArray<Quota.Window>;
  readonly observedAt: DateTime.Utc;
  readonly reportedAt: DateTime.Utc;
  readonly reportedBy: string;
  readonly machine: string;
}

const spanOf = (
  lengthMs: number,
  reset: DateTime.Utc,
): Option.Option<Quota.Span> => {
  const resetMs = DateTime.toEpochMillis(reset);
  if (resetMs <= 0) return Option.none();
  return Option.map(DateTime.make(resetMs - lengthMs), (start) => ({
    start,
    reset,
  }));
};

const cleanText = (value: string, limit: number): Option.Option<string> => {
  const trimmed = cut(value.trim(), limit);
  return trimmed === "" ? Option.none() : Option.some(trimmed);
};

/** Cleans a reported plan name: trimmed and cut to `longestPlan`, none when blank. */
export const planOf = (plan: Option.Option<string>): Option.Option<string> =>
  Option.flatMap(plan, (value) => cleanText(value, longestPlan));

/** Cleans the reporting machine tag: trimmed and cut to `longestMachine`. */
export const machineOf = (machine: string): string =>
  cut(machine.trim(), longestMachine);

/**
 * Turns windows reported by a machine into `Quota.Window` values observed at
 * `observedAt`: skips windows whose length the hub cannot hold exactly,
 * clamps percentages to 0..100, keeps the first window of each `(scope, length)`,
 * and drops a span that starts outside valid instants.
 */
export const windowsOf = (
  given: ReadonlyArray<GivenWindow>,
  observedAt: DateTime.Utc,
): ReadonlyArray<Quota.Window> => {
  const kept = new Map<string, Quota.Window>();
  for (const window of given) {
    const length = Quota.lengthOf(window.lengthMs);
    if (Option.isNone(length)) continue;
    const scope = Option.flatMap(window.scope, (value) =>
      cleanText(value, longestScope),
    );
    const key = `${Option.getOrElse(scope, () => "")}\u0000${window.lengthMs}`;
    if (kept.has(key)) continue;
    const span = Option.flatMap(window.resetsAt, (reset) =>
      spanOf(window.lengthMs, reset),
    );
    kept.set(key, {
      length: length.value,
      scope,
      source: "reported",
      used: Math.min(100, Math.max(0, window.usedPercent)),
      ...(Option.isSome(span) ? { span: span.value } : {}),
      observedAt,
    });
  }
  return [...kept.values()];
};

/** Whether `observedAt` is within the allowed clock skew ahead of `now`. */
export const isWithinClockSkew = (
  observedAt: DateTime.Utc,
  now: DateTime.Utc,
): boolean =>
  DateTime.isLessThanOrEqualTo(
    observedAt,
    DateTime.addDuration(now, maxClockSkew),
  );

/** Whether `incoming` should replace `held`: newer or equal `observedAt` wins, never going backwards. */
export const replaces = (
  incoming: ReportedQuota,
  held: ReportedQuota,
): boolean =>
  DateTime.isGreaterThanOrEqualTo(incoming.observedAt, held.observedAt);

/** A quota report targeting a pool whose kind is not `observed`. */
export class PoolNotObserved extends Schema.TaggedError<
  PoolNotObserved,
  { readonly brand: unique symbol }
>()("PoolNotObserved", {
  pool: Schema.String,
  kind: Schema.Literals(["subscription", "keyed"]),
}) {}

/** A quota report whose values break the domain rules (e.g. stamped too far in the future). */
export class ReportedQuotaRefused extends Schema.TaggedError<
  ReportedQuotaRefused,
  { readonly brand: unique symbol }
>()("ReportedQuotaRefused", {
  detail: Schema.String,
}) {}
