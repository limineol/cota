import { Context, type DateTime, Effect, Layer, Option } from "effect";
import { GitHub } from "#modules/pull-requests/02-application/interfaces/github.ts";
import * as Move from "#modules/pull-requests/03-domain/move.ts";
import {
  type ReadFailure,
  Readings,
} from "#modules/pull-requests/03-domain/readings.ts";

export interface PullRequests {
  readonly configured: boolean;
  /** When the reading answered was taken; none before the first good one. */
  readonly readAt: Option.Option<DateTime.Utc>;
  readonly failure: Option.Option<{
    readonly failure: ReadFailure;
    readonly at: DateTime.Utc;
  }>;
  readonly partial: boolean;
  readonly pullRequests: ReadonlyArray<Move.Judged>;
}

const nothing: PullRequests = {
  configured: false,
  readAt: Option.none(),
  failure: Option.none(),
  partial: false,
  pullRequests: [],
};

export class ReadPullRequests extends Context.Service<
  ReadPullRequests,
  {
    /** The latest pull request reading, each with whose move it is by now, newest change first. */
    readonly execute: Effect.Effect<PullRequests>;
  }
>()("@cota/hub/pull-requests/ReadPullRequests") {}

export const layer = (
  waitingChecks: ReadonlyArray<string>,
): Layer.Layer<ReadPullRequests, never, GitHub | Readings> =>
  Layer.effect(
    ReadPullRequests,
    Effect.gen(function* () {
      const github = yield* GitHub;
      const readings = yield* Readings;
      return ReadPullRequests.of({
        execute: Effect.gen(function* () {
          const { last, failure } = yield* readings.ask(github.pullRequests);
          if (Option.isNone(last)) {
            return { ...nothing, configured: true, failure };
          }
          const { reading, at } = last.value;
          return {
            configured: true,
            readAt: Option.some(at),
            failure,
            partial: reading.partial,
            pullRequests: yield* Move.judged(
              reading.pullRequests,
              waitingChecks,
            ),
          };
        }).pipe(Effect.withSpan("ReadPullRequests.execute")),
      });
    }),
  );

/** The query of a hub with no GitHub token, which reads nothing. */
export const unconfigured: Layer.Layer<ReadPullRequests> = Layer.succeed(
  ReadPullRequests,
  ReadPullRequests.of({ execute: Effect.succeed(nothing) }),
);
