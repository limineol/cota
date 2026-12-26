import { DateTime } from "effect";
import type { Check } from "#modules/pull-requests/03-domain/checks.ts";
import type { PullRequest } from "#modules/pull-requests/03-domain/pull-request.ts";
import * as Harness from "#shared/05-tests/harness.ts";

/** The time tests of pull requests run at. */
export const now = Harness.start;

export const minutesBefore = (minutes: number) =>
  DateTime.subtract(now, { minutes });

/** A pull request that is ready to merge, but for the fields given. */
export const pullRequest = (
  fields: Partial<PullRequest> = {},
): PullRequest => ({
  repository: "acme/api",
  number: 1,
  title: "Retry failed webhooks",
  url: "https://github.com/acme/api/pull/1",
  base: "main",
  head: "retry-webhooks",
  isCrossRepository: false,
  isDraft: false,
  updatedAt: minutesBefore(60),
  additions: 12,
  deletions: 3,
  mergeable: "MERGEABLE",
  mergeState: "CLEAN",
  isMerging: false,
  permission: "WRITE",
  reviewDecision: null,
  asked: [],
  reviewAskedAt: null,
  wantChanges: [],
  checks: [],
  hasHiddenChecks: false,
  ...fields,
});

/** A check run that ended as `conclusion` says, or has not ended when it is null. */
export const run = (
  name: string,
  conclusion: string | null,
  {
    workflow = "CI",
    startedAt = minutesBefore(50),
  }: {
    readonly workflow?: string | null;
    readonly startedAt?: DateTime.Utc | null;
  } = {},
): Check => ({
  _tag: "Run",
  workflow,
  name,
  status: conclusion === null ? "IN_PROGRESS" : "COMPLETED",
  conclusion,
  startedAt,
});

export const status = (name: string, state: string): Check => ({
  _tag: "Status",
  name,
  state,
  startedAt: minutesBefore(50),
});
