import { DateTime, Option } from "effect";

/** A check of a pull request's last commit, as GitHub gives it: a check run of a workflow or an app, or a commit status. */
export type Check =
  | {
      readonly _tag: "Run";
      /** The name of the workflow it is a run of; null when no workflow ran it. */
      readonly workflow: string | null;
      readonly name: string;
      readonly status: string;
      readonly conclusion: string | null;
      readonly startedAt: DateTime.Utc | null;
    }
  | {
      readonly _tag: "Status";
      readonly name: string;
      readonly state: string;
      readonly startedAt: DateTime.Utc | null;
    };

/** `unknown` when what the token may not read of them could change how they stand. */
export type State = "failed" | "running" | "passed" | "none" | "unknown";

/** How a pull request's checks stand together, and the names of those that failed. */
export interface Checks {
  readonly state: State;
  readonly failed: ReadonlyArray<string>;
}

const worstFirst: ReadonlyArray<State> = [
  "failed",
  "running",
  "passed",
  "none",
];

const failures = ["FAILURE", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED"];

const stateOf = (check: Check): State => {
  if (check._tag === "Status") {
    if (["FAILURE", "ERROR"].includes(check.state)) return "failed";
    if (["PENDING", "EXPECTED"].includes(check.state)) return "running";
    return check.state === "SUCCESS" ? "passed" : "none";
  }
  if (check.status !== "COMPLETED") return "running";
  if (failures.includes(check.conclusion ?? "")) return "failed";
  return ["SUCCESS", "NEUTRAL"].includes(check.conclusion ?? "")
    ? "passed"
    : "none";
};

const identityOf = (check: Check) =>
  JSON.stringify(
    check._tag === "Run" ? [check.workflow, check.name] : [check.name],
  );

/** When a check started, to order the runs of one: a run still to start is the latest, and one that ended without starting the earliest. */
const startOf = (check: Check): number => {
  if (check.startedAt !== null) return DateTime.toEpochMillis(check.startedAt);
  return stateOf(check) === "running"
    ? Number.POSITIVE_INFINITY
    : Number.NEGATIVE_INFINITY;
};

/** Whether `one` counts in place of `other`, a check of the same identity: it started later, or at the same time and stands worse. */
const supersedes = (one: Check, other: Check): boolean => {
  const [start, otherStart] = [startOf(one), startOf(other)];
  return start === otherStart
    ? worstFirst.indexOf(stateOf(one)) < worstFirst.indexOf(stateOf(other))
    : start > otherStart;
};

/** How checks stand together, each by its latest run, where one that waits for a person never counts as running. */
export const together = (
  checks: ReadonlyArray<Check>,
  waitingChecks: ReadonlyArray<string>,
): Checks => {
  const latest = new Map<string, Check>();
  for (const check of checks) {
    const identity = identityOf(check);
    const held = Option.fromUndefinedOr(latest.get(identity));
    if (Option.isNone(held) || supersedes(check, held.value)) {
      latest.set(identity, check);
    }
  }
  const counted = [...latest.values()]
    .map((check) => ({ name: check.name, state: stateOf(check) }))
    .filter(
      ({ name, state }) => state !== "running" || !waitingChecks.includes(name),
    );
  return {
    state:
      worstFirst.find((state) =>
        counted.some((check) => check.state === state),
      ) ?? "none",
    failed: [
      ...new Set(
        counted
          .filter(({ state }) => state === "failed")
          .map(({ name }) => name),
      ),
    ].sort(),
  };
};

/** How checks stand when others beside them cannot be read: one known to have failed or to be running still says so. */
export const withHidden = (known: Checks): Checks =>
  known.state === "failed" || known.state === "running"
    ? known
    : { state: "unknown", failed: [] };
