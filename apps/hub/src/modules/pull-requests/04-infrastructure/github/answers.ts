import { Schema } from "effect";
import type { Check } from "#modules/pull-requests/03-domain/checks.ts";
import type { PullRequest } from "#modules/pull-requests/03-domain/pull-request.ts";

const Time = Schema.DateTimeUtcFromString;
const Page = Schema.Struct({
  hasNextPage: Schema.Boolean,
  endCursor: Schema.NullOr(Schema.String),
});

/** What every answer of GitHub's GraphQL API has around its data. */
export const Envelope = Schema.fromJsonString(
  Schema.Struct({
    data: Schema.optionalKey(Schema.NullOr(Schema.Unknown)),
    errors: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({
          type: Schema.optionalKey(Schema.String),
          path: Schema.optionalKey(Schema.Array(Schema.Unknown)),
        }),
      ),
    ),
  }),
);

export const Listed = Schema.Struct({
  search: Schema.Struct({
    issueCount: Schema.Int,
    pageInfo: Page,
    nodes: Schema.Array(Schema.NullOr(Schema.Struct({ id: Schema.String }))),
  }),
});

const CheckNode = Schema.Union([
  Schema.Struct({
    __typename: Schema.Literal("CheckRun"),
    name: Schema.String,
    status: Schema.String,
    conclusion: Schema.NullOr(Schema.String),
    startedAt: Schema.NullOr(Time),
    checkSuite: Schema.NullOr(
      Schema.Struct({
        workflowRun: Schema.NullOr(
          Schema.Struct({ workflow: Schema.Struct({ name: Schema.String }) }),
        ),
      }),
    ),
  }),
  Schema.Struct({
    __typename: Schema.Literal("StatusContext"),
    context: Schema.String,
    state: Schema.String,
    createdAt: Time,
  }),
]);

const Commits = Schema.Struct({
  nodes: Schema.Array(
    Schema.Struct({
      commit: Schema.Struct({
        statusCheckRollup: Schema.NullOr(
          Schema.Struct({
            contexts: Schema.NullOr(
              Schema.Struct({
                pageInfo: Page,
                nodes: Schema.Array(Schema.NullOr(CheckNode)),
              }),
            ),
          }),
        ),
      }),
    }),
  ),
});
type Commits = typeof Commits.Type;

const PullRequestNode = Schema.Struct({
  id: Schema.String,
  number: Schema.Int,
  title: Schema.String,
  url: Schema.String.check(Schema.isPattern(/^https:\/\//)),
  isDraft: Schema.Boolean,
  updatedAt: Time,
  additions: Schema.Int,
  deletions: Schema.Int,
  baseRefName: Schema.String,
  headRefName: Schema.String,
  isCrossRepository: Schema.Boolean,
  mergeable: Schema.String,
  mergeStateStatus: Schema.String,
  isInMergeQueue: Schema.Boolean,
  autoMergeRequest: Schema.NullOr(Schema.Unknown),
  reviewDecision: Schema.NullOr(Schema.String),
  repository: Schema.Struct({
    nameWithOwner: Schema.String,
    viewerPermission: Schema.NullOr(Schema.String),
  }),
  reviewRequests: Schema.NullOr(
    Schema.Struct({
      nodes: Schema.Array(
        Schema.Struct({
          requestedReviewer: Schema.NullOr(
            Schema.Struct({
              __typename: Schema.String,
              login: Schema.optionalKey(Schema.String),
              slug: Schema.optionalKey(Schema.String),
            }),
          ),
        }),
      ),
    }),
  ),
  latestOpinionatedReviews: Schema.NullOr(
    Schema.Struct({
      nodes: Schema.Array(
        Schema.Struct({
          state: Schema.String,
          author: Schema.NullOr(Schema.Struct({ login: Schema.String })),
        }),
      ),
    }),
  ),
  timelineItems: Schema.Struct({
    nodes: Schema.Array(Schema.Struct({ createdAt: Time })),
  }),
  commits: Commits,
});
export type PullRequestNode = typeof PullRequestNode.Type;

export const Details = Schema.Struct({
  nodes: Schema.Array(Schema.NullOr(PullRequestNode)),
});

export const Merges = Schema.Struct({
  nodes: Schema.Array(
    Schema.NullOr(
      Schema.Struct({
        id: Schema.String,
        mergeable: Schema.String,
        mergeStateStatus: Schema.String,
      }),
    ),
  ),
});

export const MoreChecks = Schema.Struct({
  node: Schema.NullOr(Schema.Struct({ commits: Commits })),
});

/** One page of a pull request's checks, and the cursor the next is read after. */
export const checksOf = (
  commits: Commits,
): { readonly checks: ReadonlyArray<Check>; readonly next: string | null } => {
  const contexts = commits.nodes.at(-1)?.commit.statusCheckRollup?.contexts;
  if (contexts == null) return { checks: [], next: null };
  return {
    checks: contexts.nodes
      .filter((node) => node !== null)
      .map(
        (node): Check =>
          node.__typename === "CheckRun"
            ? {
                _tag: "Run",
                workflow: node.checkSuite?.workflowRun?.workflow.name ?? null,
                name: node.name,
                status: node.status,
                conclusion: node.conclusion,
                startedAt: node.startedAt,
              }
            : {
                _tag: "Status",
                name: node.context,
                state: node.state,
                startedAt: node.createdAt,
              },
      ),
    next: contexts.pageInfo.hasNextPage ? contexts.pageInfo.endCursor : null,
  };
};

export const pullRequestOf = (
  node: PullRequestNode,
  { checks, hasHiddenChecks }: Pick<PullRequest, "checks" | "hasHiddenChecks">,
): PullRequest => ({
  repository: node.repository.nameWithOwner,
  number: node.number,
  title: node.title,
  url: node.url,
  base: node.baseRefName,
  head: node.headRefName,
  isCrossRepository: node.isCrossRepository,
  isDraft: node.isDraft,
  updatedAt: node.updatedAt,
  additions: node.additions,
  deletions: node.deletions,
  mergeable: node.mergeable,
  mergeState: node.mergeStateStatus,
  isMerging: node.isInMergeQueue || node.autoMergeRequest !== null,
  permission: node.repository.viewerPermission,
  reviewDecision: node.reviewDecision,
  asked: (node.reviewRequests?.nodes ?? []).map(
    ({ requestedReviewer: reviewer }) => ({
      name: reviewer?.login ?? reviewer?.slug ?? null,
      isTeam: reviewer?.slug !== undefined,
    }),
  ),
  reviewAskedAt: node.timelineItems.nodes.at(-1)?.createdAt ?? null,
  // GitHub shows a deleted account as `ghost`, and gives its reviews no author.
  wantChanges: (node.latestOpinionatedReviews?.nodes ?? [])
    .filter(({ state }) => state === "CHANGES_REQUESTED")
    .map(({ author }) => author?.login ?? "ghost"),
  checks,
  hasHiddenChecks,
});
