import { DateTime, Schema } from "effect";
import type { Check } from "#modules/pull-requests/03-domain/checks.ts";
import type { PullRequest } from "#modules/pull-requests/03-domain/pull-request.ts";
import type { Script, Seen } from "#shared/05-tests/fake-provider.ts";

/** What GitHub is asked: a query and the variables it takes. */
export const Asked = Schema.fromJsonString(
  Schema.Struct({
    query: Schema.String,
    variables: Schema.Struct({
      after: Schema.optionalKey(Schema.NullOr(Schema.String)),
      ids: Schema.optionalKey(Schema.Array(Schema.String)),
      id: Schema.optionalKey(Schema.String),
    }),
  }),
);

export const askedOf = (seen: Seen) =>
  Schema.decodeSync(Asked)(new TextDecoder().decode(seen.body));

const page = 100;

const iso = (at: DateTime.Utc | null) =>
  at === null ? null : DateTime.formatIso(at);

const idOf = (index: number) => `PR_${index}`;

const paged = <A>(all: ReadonlyArray<A>, after: string | null | undefined) => {
  const from = Number(after ?? 0);
  const hasNextPage = from + page < all.length;
  return {
    pageInfo: { hasNextPage, endCursor: String(from + page) },
    nodes: all.slice(from, from + page),
  };
};

const checkNode = (check: Check) =>
  check._tag === "Run"
    ? {
        __typename: "CheckRun",
        name: check.name,
        status: check.status,
        conclusion: check.conclusion,
        startedAt: iso(check.startedAt),
        checkSuite: {
          workflowRun:
            check.workflow === null
              ? null
              : { workflow: { name: check.workflow } },
        },
      }
    : {
        __typename: "StatusContext",
        context: check.name,
        state: check.state,
        createdAt: iso(check.startedAt),
      };

const commitsOf = (
  { checks }: PullRequest,
  after: string | null | undefined,
  isRefused: boolean,
) => {
  const contexts = paged(checks, after);
  return {
    nodes: [
      {
        commit: {
          statusCheckRollup:
            contexts.nodes.length === 0
              ? null
              : {
                  contexts: {
                    ...contexts,
                    nodes: contexts.nodes.map((check) =>
                      isRefused && check._tag === "Run"
                        ? null
                        : checkNode(check),
                    ),
                  },
                },
        },
      },
    ],
  };
};

const refusal = (path: ReadonlyArray<string | number>) => ({
  type: "FORBIDDEN",
  path: [
    ...path,
    ...["commits", "nodes", 0, "commit"],
    ...["statusCheckRollup", "contexts", "nodes", 0],
  ],
  message: "Resource not accessible by personal access token",
});

const reviewerNode = ({ name, isTeam }: PullRequest["asked"][number]) => ({
  requestedReviewer:
    name === null
      ? null
      : isTeam
        ? { __typename: "Team", slug: name }
        : { __typename: "User", login: name },
});

const nodeOf = (pullRequest: PullRequest, id: string, isRefused: boolean) => ({
  id,
  number: pullRequest.number,
  title: pullRequest.title,
  url: pullRequest.url,
  isDraft: pullRequest.isDraft,
  updatedAt: iso(pullRequest.updatedAt),
  additions: pullRequest.additions,
  deletions: pullRequest.deletions,
  baseRefName: pullRequest.base,
  headRefName: pullRequest.head,
  isCrossRepository: pullRequest.isCrossRepository,
  mergeable: pullRequest.mergeable,
  mergeStateStatus: pullRequest.mergeState,
  isInMergeQueue: pullRequest.isMerging,
  autoMergeRequest: null,
  reviewDecision: pullRequest.reviewDecision,
  repository: {
    nameWithOwner: pullRequest.repository,
    viewerPermission: pullRequest.permission,
  },
  reviewRequests: { nodes: pullRequest.asked.map(reviewerNode) },
  latestOpinionatedReviews: {
    nodes: pullRequest.wantChanges.map((login) => ({
      state: "CHANGES_REQUESTED",
      author: login === "ghost" ? null : { login },
    })),
  },
  timelineItems: {
    nodes:
      pullRequest.reviewAskedAt === null
        ? []
        : [{ createdAt: iso(pullRequest.reviewAskedAt) }],
  },
  commits: commitsOf(pullRequest, null, isRefused),
});

export const json = (body: unknown, rest: Script = {}): Script => ({
  headers: [["content-type", "application/json"]],
  ...rest,
  chunks: [JSON.stringify(body)],
});

const notFound = (path: ReadonlyArray<string | number>) => ({
  type: "NOT_FOUND",
  path,
  message: "Could not resolve to a node with the global id.",
});

/**
 * GitHub's GraphQL API over the pull requests given, for the adapter's four
 * queries: 100 a page, `counted` in all, those at the indexes of `gone`
 * listed but gone when asked for by id. `refuses` says of which, by index and
 * page, the token may not read the check runs. `merges` gives what a pull request,
 * by index, has changed to when it is asked for the nth time whether it
 * merges, or null when it is gone by then.
 */
export const answering = (
  pullRequests: ReadonlyArray<PullRequest>,
  {
    counted = pullRequests.length,
    gone = [],
    refuses = () => false,
    merges = () => ({}),
  }: {
    readonly counted?: number;
    readonly gone?: ReadonlyArray<number>;
    readonly refuses?: (
      index: number,
      after: string | null | undefined,
    ) => boolean;
    readonly merges?: (
      index: number,
      time: number,
    ) => Partial<Pick<PullRequest, "mergeable" | "mergeState">> | null;
  } = {},
) => {
  let mergesAsked = 0;
  return (seen: Seen): Script => {
    const { query, variables } = askedOf(seen);
    const indexOf = (id: string) => Number(id.slice(3));
    const found = (id: string) => {
      const index = indexOf(id);
      return gone.includes(index) ? undefined : pullRequests[index];
    };
    if (query.includes("search(")) {
      const ids = pullRequests.map((_, index) => ({ id: idOf(index) }));
      return json({
        data: {
          search: { issueCount: counted, ...paged(ids, variables.after) },
        },
      });
    }
    if (variables.ids !== undefined && !query.includes("title")) {
      mergesAsked++;
      return json({
        data: {
          nodes: variables.ids.map((id) => {
            const merge = merges(indexOf(id), mergesAsked);
            if (merge === null) return null;
            const { mergeable, mergeState } = { ...found(id), ...merge };
            return { id, mergeable, mergeStateStatus: mergeState };
          }),
        },
      });
    }
    if (variables.ids !== undefined) {
      const nodes = variables.ids.map((id) => {
        const pullRequest = found(id);
        return pullRequest === undefined
          ? null
          : nodeOf(pullRequest, id, refuses(indexOf(id), null));
      });
      const errors = nodes.flatMap((node, index) =>
        node === null
          ? [notFound(["nodes", index])]
          : refuses(indexOf(node.id), null)
            ? [refusal(["nodes", index])]
            : [],
      );
      return json({
        data: { nodes },
        ...(errors.length === 0 ? {} : { errors }),
      });
    }
    const id = variables.id ?? "";
    const pullRequest = found(id);
    const isRefused = refuses(indexOf(id), variables.after);
    return pullRequest === undefined
      ? json({ data: { node: null }, errors: [notFound(["node"])] })
      : json({
          data: {
            node: {
              commits: commitsOf(pullRequest, variables.after, isRefused),
            },
          },
          ...(isRefused ? { errors: [refusal(["node"])] } : {}),
        });
  };
};
