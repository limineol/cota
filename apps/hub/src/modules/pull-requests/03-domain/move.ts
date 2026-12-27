import { DateTime, Duration, Effect, Schema } from "effect";
import * as Checks from "./checks.ts";
import { isMergeUnknown, type PullRequest } from "./pull-request.ts";

export const Group = Schema.Literals([
  "you",
  "fix",
  "others",
  "draft",
  "stale",
]);
export type Group = typeof Group.Type;

export const Reason = Schema.Literals([
  "conflicts",
  "checks-failed",
  "changes-requested",
  "maintainer",
  "merging",
  "checks-running",
  "merge-unknown",
  "review",
  "no-reviewer",
  "behind",
  "blocked",
  "checks-unknown",
  "ready",
  "draft",
]);
export type Reason = typeof Reason.Type;

/** How long a pull request nothing changes on is left before it is stale. */
const staleAfter = Duration.days(14);

/** A pull request with whose move it is and why. */
export interface Judged {
  readonly pullRequest: PullRequest;
  readonly group: Group;
  readonly reason: Reason;
  readonly checks: Checks.Checks;
  readonly changesRequestedBy: ReadonlyArray<string>;
  /** The number of the pull request it is stacked on, in the same repository. */
  readonly stackedOn: number | null;
}

const groupOf: Record<Exclude<Reason, "draft">, "you" | "fix" | "others"> = {
  conflicts: "fix",
  "checks-failed": "fix",
  "changes-requested": "fix",
  maintainer: "others",
  merging: "others",
  "checks-running": "others",
  "merge-unknown": "others",
  review: "others",
  "no-reviewer": "you",
  behind: "you",
  blocked: "you",
  "checks-unknown": "you",
  ready: "you",
};

const mayMerge = ["WRITE", "MAINTAIN", "ADMIN"];

/** Whether changes were asked for, by GitHub's decision or, where no review is required, by a reviewer's latest opinion. */
const areChangesWanted = ({ reviewDecision, wantChanges }: PullRequest) =>
  reviewDecision === "CHANGES_REQUESTED" ||
  (reviewDecision === null && wantChanges.length > 0);

const isAskedAgain = ({ wantChanges, asked }: PullRequest) =>
  wantChanges.length > 0 &&
  wantChanges.every((reviewer) =>
    asked.some(({ name, isTeam }) => !isTeam && name === reviewer),
  );

/** The first reason of the pull requests spec's table that holds. */
const reasonOf = (
  pullRequest: PullRequest,
  checks: Checks.State,
): Exclude<Reason, "draft"> => {
  const { mergeable, mergeState, permission, asked } = pullRequest;
  const changesWanted = areChangesWanted(pullRequest);
  const reviewWanted =
    pullRequest.reviewDecision === "REVIEW_REQUIRED" || changesWanted;
  if (mergeable === "CONFLICTING" || mergeState === "DIRTY") return "conflicts";
  if (checks === "failed") return "checks-failed";
  if (changesWanted && !isAskedAgain(pullRequest)) return "changes-requested";
  if (permission === null || !mayMerge.includes(permission)) {
    return "maintainer";
  }
  if (pullRequest.isMerging) return "merging";
  if (checks === "running") return "checks-running";
  if (isMergeUnknown(pullRequest)) return "merge-unknown";
  if (reviewWanted) return asked.length > 0 ? "review" : "no-reviewer";
  if (mergeState === "BEHIND") return "behind";
  if (mergeState === "BLOCKED") return "blocked";
  if (checks === "unknown") return "checks-unknown";
  return "ready";
};

/** The pull request a branch starts from: the lowest numbered of the reading, in the same repository, whose own branch is its base. */
const stackedOn = (
  pullRequest: PullRequest,
  all: ReadonlyArray<PullRequest>,
): number | null => {
  const under = all
    .filter(
      (other) =>
        other.repository === pullRequest.repository &&
        other.number !== pullRequest.number &&
        !other.isCrossRepository &&
        other.head === pullRequest.base,
    )
    .map(({ number }) => number);
  return under.length === 0 ? null : Math.min(...under);
};

const byCodePoint = (one: string, other: string) =>
  one < other ? -1 : one > other ? 1 : 0;

const newestFirst = (one: PullRequest, other: PullRequest) =>
  DateTime.toEpochMillis(other.updatedAt) -
    DateTime.toEpochMillis(one.updatedAt) ||
  byCodePoint(one.repository, other.repository) ||
  one.number - other.number;

/** Whose move each pull request of a reading is now, newest change first (PR1 to PR4). */
export const judged = Effect.fn("Move.judged")(function* (
  pullRequests: ReadonlyArray<PullRequest>,
  waitingChecks: ReadonlyArray<string>,
) {
  const now = yield* DateTime.now;
  const staleSince = DateTime.subtractDuration(now, staleAfter);
  return [...pullRequests].sort(newestFirst).map((pullRequest): Judged => {
    const known = Checks.together(pullRequest.checks, waitingChecks);
    const checks = pullRequest.hasHiddenChecks
      ? Checks.withHidden(known)
      : known;
    const found = reasonOf(pullRequest, checks.state);
    const reason =
      pullRequest.isDraft &&
      groupOf[found] !== "fix" &&
      found !== "checks-running"
        ? "draft"
        : found;
    const isStale = DateTime.isLessThanOrEqualTo(
      pullRequest.updatedAt,
      staleSince,
    );
    return {
      pullRequest,
      group: isStale ? "stale" : pullRequest.isDraft ? "draft" : groupOf[found],
      reason,
      checks,
      changesRequestedBy: areChangesWanted(pullRequest)
        ? [...pullRequest.wantChanges].sort()
        : [],
      stackedOn: stackedOn(pullRequest, pullRequests),
    };
  });
});
