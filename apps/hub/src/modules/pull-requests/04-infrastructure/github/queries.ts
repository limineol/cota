/** The ids of the open pull requests the token's user wrote, newest change first, 100 a page. */
export const listQuery = `query($after: String) {
  search(query: "is:pr is:open author:@me archived:false sort:updated-desc", type: ISSUE, first: 100, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { id } }
  }
}`;

const commits = (contexts: string) => `commits(last: 1) {
  nodes {
    commit {
      statusCheckRollup {
        contexts(${contexts}) {
          pageInfo { hasNextPage endCursor }
          nodes {
            __typename
            ... on CheckRun {
              name status conclusion startedAt
              checkSuite { workflowRun { workflow { name } } }
            }
            ... on StatusContext { context state createdAt }
          }
        }
      }
    }
  }
}`;

/** What the hub reads of each pull request, by id, with the first 100 of its checks. */
export const detailsQuery = `query($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on PullRequest {
      id number title url isDraft updatedAt additions deletions
      baseRefName headRefName isCrossRepository
      mergeable mergeStateStatus isInMergeQueue autoMergeRequest { enabledAt }
      reviewDecision
      repository { nameWithOwner viewerPermission }
      reviewRequests(first: 20) {
        nodes {
          requestedReviewer {
            __typename
            ... on User { login }
            ... on Team { slug }
            ... on Bot { login }
            ... on Mannequin { login }
          }
        }
      }
      latestOpinionatedReviews(first: 20) { nodes { state author { login } } }
      timelineItems(last: 1, itemTypes: [REVIEW_REQUESTED_EVENT]) {
        nodes { ... on ReviewRequestedEvent { createdAt } }
      }
      ${commits("first: 100")}
    }
  }
}`;

/** Whether each pull request merges, which GitHub works out once it is asked. */
export const mergeQuery = `query($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on PullRequest { id mergeable mergeStateStatus }
  }
}`;

/** The checks of one pull request after a cursor, 100 a page. */
export const checksQuery = `query($id: ID!, $after: String) {
  node(id: $id) {
    ... on PullRequest { ${commits("first: 100, after: $after")} }
  }
}`;
