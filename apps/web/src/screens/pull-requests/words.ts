import type { ChecksState } from "@cota/ui/components/pull-request";
import type { Group } from "#shared/domain/pull-requests.ts";
import { counted } from "#shared/words.ts";
import type { PullRequest } from "./queries.ts";

export const groupWord: Record<Group, string> = {
  you: "Your move",
  fix: "Needs fixing",
  others: "Waiting on others",
  draft: "Drafts",
  stale: "Untouched for 14 days",
};

/** Why a pull request is in its group, naming its base or its failed check where that is the reason. */
export const reasonWord = ({
  reason,
  base,
  failedChecks,
}: Pick<PullRequest, "reason" | "base" | "failedChecks">): string => {
  switch (reason) {
    case "conflicts":
      return `Conflicts with ${base}`;
    case "behind":
      return `Behind ${base}`;
    case "checks-failed":
      return failedChecks.length === 1
        ? `${failedChecks[0]} failed`
        : `${counted(failedChecks.length)} checks failed`;
    default:
      return plainReason[reason];
  }
};

const plainReason: Record<
  Exclude<PullRequest["reason"], "conflicts" | "behind" | "checks-failed">,
  string
> = {
  "changes-requested": "Changes requested",
  maintainer: "Waiting for a maintainer to merge",
  merging: "Set to merge by itself",
  "checks-running": "Checks running",
  "merge-unknown": "GitHub is still checking whether it merges",
  review: "Waiting for a review",
  "no-reviewer": "Nobody is asked to review",
  blocked: "Blocked by GitHub",
  "checks-unknown": "Ready if its checks passed",
  ready: "Ready to merge",
  draft: "Draft",
};

const checksWord: Record<ChecksState, string> = {
  passed: "Checks passed",
  running: "Checks running",
  failed: "Checks failed",
  none: "No checks",
  unknown: "Checks not readable with this token",
};

export const checksLabel = ({ checks, failedChecks }: PullRequest) =>
  failedChecks.length === 0
    ? checksWord[checks]
    : `Failed: ${failedChecks.join(", ")}`;
