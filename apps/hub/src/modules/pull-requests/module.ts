import { Layer, Option, type Redacted } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { Api } from "#api.ts";
import * as PullRequestsHandlers from "#modules/pull-requests/01-presentation/pull-requests.handlers.ts";
import * as ReadPullRequests from "#modules/pull-requests/02-application/queries/read-pull-requests.query.ts";
import * as Readings from "#modules/pull-requests/03-domain/readings.ts";
import * as GitHubOverHttp from "#modules/pull-requests/04-infrastructure/github/github.ts";

export interface Options {
  /** The owner's GitHub token and the checks that wait for a person; none, and GitHub is never called. */
  readonly github: Option.Option<{
    readonly token: Redacted.Redacted<string>;
    readonly waitingChecks: ReadonlyArray<string>;
  }>;
  /** GitHub's own unless a test says otherwise. */
  readonly endpoint?: string | undefined;
}

export const layer = ({ github, endpoint }: Options) =>
  Option.match(github, {
    onNone: () => ReadPullRequests.unconfigured,
    onSome: ({ token, waitingChecks }) =>
      ReadPullRequests.layer(waitingChecks).pipe(
        Layer.provide([
          Readings.layer,
          GitHubOverHttp.layer({ token, endpoint }),
        ]),
      ),
  });

/** The handlers of the `pull-requests` group. */
export const api = HttpApiBuilder.group(
  Api,
  "pull-requests",
  PullRequestsHandlers.build,
);
