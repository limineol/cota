import type { ChecksState } from "@cota/ui/components/pull-request";
import type { Group } from "#shared/domain/pull-requests.ts";
import type { PullRequest } from "./queries.ts";

export const groupWord: Record<Group, string> = {
  you: "Your move",
  fix: "Needs fixing",
  others: "Waiting on others",
  draft: "Drafts",
  stale: "Untouched for 14 days",
};

export const reasonWord: Record<PullRequest["reason"], string> = {
  conflicts: "Conflicts with its base",
  "checks-failed": "Checks failed",
  "changes-requested": "Changes requested",
  maintainer: "Waiting for a maintainer to merge",
  merging: "Set to merge by itself",
  "checks-running": "Checks running",
  "merge-unknown": "GitHub is still checking whether it merges",
  review: "Waiting for a review",
  "no-reviewer": "Nobody is asked to review",
  behind: "Behind its base",
  blocked: "Blocked by GitHub",
  ready: "Ready to merge",
  draft: "Draft",
};

const checksWord: Record<ChecksState, string> = {
  passed: "Checks passed",
  running: "Checks running",
  failed: "Checks failed",
  none: "No checks",
};

export const checksLabel = ({ checks, failedChecks }: PullRequest) =>
  failedChecks.length === 0
    ? checksWord[checks]
    : `Failed: ${failedChecks.join(", ")}`;
