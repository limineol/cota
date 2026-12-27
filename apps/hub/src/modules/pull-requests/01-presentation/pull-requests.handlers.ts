import { Effect, Option } from "effect";
import type { HttpApiBuilder } from "effect/http-api";
import { ReadPullRequests } from "#modules/pull-requests/02-application/queries/read-pull-requests.query.ts";
import type { Judged } from "#modules/pull-requests/03-domain/move.ts";
import type * as PullRequestsApi from "./pull-requests.api.ts";

const pullRequestOf = ({ pullRequest, checks, ...judged }: Judged) => ({
  repository: pullRequest.repository,
  number: pullRequest.number,
  title: pullRequest.title,
  url: pullRequest.url,
  base: pullRequest.base,
  group: judged.group,
  reason: judged.reason,
  checks: checks.state,
  failedChecks: checks.failed,
  reviewers: pullRequest.asked
    .flatMap(({ name }) => (name === null ? [] : [name]))
    .sort(),
  reviewAskedAt: pullRequest.reviewAskedAt,
  changesRequestedBy: judged.changesRequestedBy,
  additions: pullRequest.additions,
  deletions: pullRequest.deletions,
  updatedAt: pullRequest.updatedAt,
  stackedOn: judged.stackedOn,
});

export const build = (
  handlers: HttpApiBuilder.Handlers.FromGroup<typeof PullRequestsApi.group>,
) =>
  Effect.gen(function* () {
    const readPullRequests = yield* ReadPullRequests;
    return handlers.handle("list", () =>
      Effect.map(readPullRequests.execute, (answer) => ({
        configured: answer.configured,
        readAt: Option.getOrNull(answer.readAt),
        failure: Option.getOrNull(
          Option.map(answer.failure, ({ failure, at }) => ({
            kind: failure.kind,
            detail: failure.detail,
            at,
          })),
        ),
        partial: answer.partial,
        pullRequests: answer.pullRequests.map(pullRequestOf),
      })),
    );
  });
