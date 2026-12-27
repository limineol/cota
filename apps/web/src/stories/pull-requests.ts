import { answer, type Fixture, never, problem } from "./fake-api.ts";
import { displayNames, owner } from "./fixtures.ts";
import { now } from "./overview.ts";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

const iso = (moment: number) => new Date(moment).toISOString();

type Answer = Parameters<typeof answer<"pull-requests", "list">>[2];
type PullRequest = Answer["pullRequests"][number];

const pullRequest = (
  repository: string,
  number: number,
  changed: number,
  shape: Pick<PullRequest, "title" | "group" | "reason"> & Partial<PullRequest>,
): PullRequest => ({
  repository,
  number,
  url: `https://github.com/${repository}/pull/${number}`,
  base: "main",
  checks: "passed",
  failedChecks: [],
  reviewers: [],
  reviewAskedAt: null,
  changesRequestedBy: [],
  additions: 42,
  deletions: 7,
  updatedAt: iso(now - changed),
  stackedOn: null,
  ...shape,
});

export const longTitle =
  "Retry the webhook sender when the receiver resets the connection, back off when it answers 429, and give up after a day with a line in the log that names the receiver and the event it never took";

/** Pull requests of three owners in every group, newest change first as the hub gives them. */
export const manyPullRequests: ReadonlyArray<PullRequest> = [
  pullRequest("acme/api", 88, 6 * minute, {
    title: longTitle,
    group: "you",
    reason: "ready",
    additions: 1204,
    deletions: 380,
  }),
  pullRequest("acme/api", 91, 20 * minute, {
    title: "Cache the search facets",
    group: "fix",
    reason: "checks-failed",
    checks: "failed",
    failedChecks: ["build", "lint"],
  }),
  pullRequest("acme/web", 40, 35 * minute, {
    title: "Move the billing page to the new grid",
    group: "others",
    reason: "checks-running",
    checks: "running",
  }),
  pullRequest("acme/api", 95, 50 * minute, {
    title: "Draft the export as a stream",
    group: "draft",
    reason: "draft",
    checks: "none",
  }),
  pullRequest("acme/api", 96, hour, {
    title: "Stream the export's headers first",
    group: "draft",
    reason: "checks-failed",
    checks: "failed",
    failedChecks: ["test"],
    base: "export-stream",
    stackedOn: 95,
  }),
  pullRequest("orchard/mail", 12, 2 * hour, {
    title: "Send the welcome email from a queue",
    group: "others",
    reason: "review",
    reviewers: ["ana", "bo", "chidi", "mail-team"],
    reviewAskedAt: iso(now - 5 * hour),
  }),
  pullRequest("acme/api", 89, 3 * hour, {
    title: "Name the receiver in the log",
    group: "you",
    reason: "no-reviewer",
    base: "retry-webhooks",
    stackedOn: 88,
  }),
  pullRequest("harbour/charts", 7, 2 * day, {
    title: "Draw empty days",
    group: "others",
    reason: "maintainer",
    checks: "none",
  }),
  pullRequest("acme/web", 31, 3 * day, {
    title: "Replace the date picker",
    group: "fix",
    reason: "changes-requested",
    changesRequestedBy: ["ana"],
  }),
  pullRequest("orchard/mail", 3, 40 * day, {
    title: "Try another template language",
    group: "stale",
    reason: "conflicts",
  }),
];

/** One pull request for each reason whose words name its base or its checks, or that its checks cannot be read. */
export const wordedPullRequests: ReadonlyArray<PullRequest> = [
  pullRequest("acme/api", 101, 5 * minute, {
    title: "Close idle connections",
    group: "you",
    reason: "checks-unknown",
    checks: "unknown",
  }),
  pullRequest("acme/api", 102, 10 * minute, {
    title: "Count retries by receiver",
    group: "you",
    reason: "behind",
  }),
  pullRequest("acme/web", 103, 15 * minute, {
    title: "Sort the invoices by date",
    group: "fix",
    reason: "conflicts",
    base: "billing-grid-with-filters-totals-and-a-sticky-head",
  }),
  pullRequest("acme/web", 104, 20 * minute, {
    title: "Keep the filters in the address",
    group: "fix",
    reason: "checks-failed",
    checks: "failed",
    failedChecks: ["end-to-end / browsers (webkit, phone, shard 3 of 8)"],
  }),
  pullRequest("acme/web", 105, 25 * minute, {
    title: "Load the charts later",
    group: "fix",
    reason: "checks-failed",
    checks: "failed",
    failedChecks: ["build", "lint", "test"],
  }),
];

const read = (body: Partial<Answer>): Fixture =>
  answer("pull-requests", "list", {
    configured: true,
    readAt: iso(now - 5 * minute),
    failure: null,
    partial: false,
    pullRequests: [...manyPullRequests],
    ...body,
  });

const shared: ReadonlyArray<Fixture> = [owner, displayNames];

const failure: Answer["failure"] = {
  kind: "failed",
  detail: "GitHub answered 502.",
  at: iso(now - 2 * minute),
};

export const everyGroup = [...shared, read({})];
export const worded = [
  ...shared,
  read({ pullRequests: [...wordedPullRequests] }),
];
export const partOfMany = [...shared, read({ partial: true })];
export const noneOpen = [...shared, read({ pullRequests: [] })];
export const failedSince = [...shared, read({ failure })];
export const neverRead = [
  ...shared,
  read({ readAt: null, pullRequests: [], failure }),
];
export const notSetUp = [
  ...shared,
  read({ configured: false, readAt: null, pullRequests: [] }),
];
export const loadingPullRequests = [...shared, never("pull-requests", "list")];
export const hubFailed = [
  ...shared,
  problem("pull-requests", "list", {
    type: "urn:cota:not-allowed",
    status: 403,
    detail: "This hub key may not read the owner's pull requests.",
  }),
];
