import type { DateTime } from "effect";
import type { Check } from "./checks.ts";

/** Someone asked for a review: a person or an app by login, a team by its slug, or null for one the token may not see. */
export interface Asked {
  readonly name: string | null;
  readonly isTeam: boolean;
}

/** One of the owner's open pull requests, as GitHub gives it. */
export interface PullRequest {
  readonly repository: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly base: string;
  readonly head: string;
  /** Whether its branch is a fork's. */
  readonly isCrossRepository: boolean;
  readonly isDraft: boolean;
  readonly updatedAt: DateTime.Utc;
  readonly additions: number;
  readonly deletions: number;
  readonly mergeable: string;
  readonly mergeState: string;
  /** Whether it is in a merge queue, or set to merge by itself. */
  readonly isMerging: boolean;
  /** What the token's user may do in the repository; null for nothing. */
  readonly permission: string | null;
  /** GitHub's decision on its reviews; null where the repository requires none. */
  readonly reviewDecision: string | null;
  readonly asked: ReadonlyArray<Asked>;
  readonly reviewAskedAt: DateTime.Utc | null;
  /** The reviewers whose latest opinion asks for changes. */
  readonly wantChanges: ReadonlyArray<string>;
  readonly checks: ReadonlyArray<Check>;
  /** Whether it has checks the token may not read, besides `checks`. */
  readonly hasHiddenChecks: boolean;
}

/** Whether GitHub has not worked out yet whether it merges. */
export const isMergeUnknown = ({
  mergeable,
  mergeState,
}: Pick<PullRequest, "mergeable" | "mergeState">) =>
  mergeable === "UNKNOWN" || mergeState === "UNKNOWN";

/** Every open pull request of the owner's, as GitHub answered at one time. */
export interface PullRequestReading {
  readonly pullRequests: ReadonlyArray<PullRequest>;
  /** Whether GitHub counts more than its search gives. */
  readonly partial: boolean;
}
