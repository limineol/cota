import { Context, type Effect } from "effect";
import type { PullRequestReading } from "#modules/pull-requests/03-domain/pull-request.ts";
import type { ReadFailure } from "#modules/pull-requests/03-domain/readings.ts";

/** GitHub, asked with the owner's token. */
export class GitHub extends Context.Service<
  GitHub,
  {
    /** Every open pull request of the token's user in repositories that are not archived, whole or a failure. */
    readonly pullRequests: Effect.Effect<PullRequestReading, ReadFailure>;
  }
>()("@cota/hub/pull-requests/GitHub") {}
