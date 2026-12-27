import {
  Context,
  DateTime,
  Duration,
  Effect,
  Fiber,
  Layer,
  Option,
  Ref,
  Result,
  Schema,
} from "effect";
import type { PullRequestReading } from "./pull-request.ts";

/** How long a reading is good for, and how long the first failure holds the next one back. */
const period = Duration.minutes(2);

/** The longest failures hold the next reading back, whatever their number. */
const longestBackoff = Duration.minutes(15);

export const FailureKind = Schema.Literals([
  "refused",
  "rate-limited",
  "failed",
  "unreachable",
  "unreadable",
]);

/** Why GitHub gave no pull request reading. */
export class ReadFailure extends Schema.TaggedError<
  ReadFailure,
  { readonly brand: unique symbol }
>()("ReadFailure", {
  kind: FailureKind,
  /** One sentence of the hub's, never a body, a value from it, a header or the token. */
  detail: Schema.String,
  /** When the rate limit ends, where GitHub says. */
  retryAt: Schema.Option(Schema.DateTimeUtc),
}) {}

/** What the hub keeps of the readings it took. */
export interface Kept {
  /** The last good reading and when it ended. */
  readonly last: Option.Option<{
    readonly reading: PullRequestReading;
    readonly at: DateTime.Utc;
  }>;
  /** The latest failure since that reading. */
  readonly failure: Option.Option<{
    readonly failure: ReadFailure;
    readonly at: DateTime.Utc;
  }>;
}

interface State extends Kept {
  /** How many readings have failed in a row. */
  readonly failures: number;
  readonly nextAt: Option.Option<DateTime.Utc>;
  /** Starts the reading that runs once, in the layer's scope, and gives its fiber. */
  readonly running: Option.Option<Effect.Effect<Fiber.Fiber<void>>>;
}

const nothing: State = {
  last: Option.none(),
  failure: Option.none(),
  failures: 0,
  nextAt: Option.none(),
  running: Option.none(),
};

const afterFailure = (
  state: State,
  failure: ReadFailure,
  at: DateTime.Utc,
): State => {
  const waited = DateTime.addDuration(
    at,
    Duration.min(Duration.times(period, 2 ** state.failures), longestBackoff),
  );
  return {
    ...state,
    failure: Option.some({ failure, at }),
    failures: state.failures + 1,
    nextAt: Option.some(
      Option.match(failure.retryAt, {
        onNone: () => waited,
        onSome: (retryAt) => DateTime.max(waited, retryAt),
      }),
    ),
  };
};

/** The pull request readings, kept in memory since the hub started and taken on demand. */
export class Readings extends Context.Service<
  Readings,
  {
    /**
     * What is kept, once `read` has been started if a reading is due and
     * none runs. A caller waits for the reading that runs only while there
     * is no good one (PR6, PR7). A reading runs to its end, and is kept,
     * even when nobody waits for it any more.
     */
    readonly ask: (
      read: Effect.Effect<PullRequestReading, ReadFailure>,
    ) => Effect.Effect<Kept>;
  }
>()("@cota/hub/pull-requests/Readings") {}

export const layer: Layer.Layer<Readings> = Layer.effect(
  Readings,
  Effect.gen(function* () {
    const scope = yield* Effect.scope;
    const state = yield* Ref.make(nothing);

    const run = (read: Effect.Effect<PullRequestReading, ReadFailure>) =>
      Effect.gen(function* () {
        const outcome = yield* Effect.result(read);
        const at = yield* DateTime.now;
        yield* Ref.update(state, (held) =>
          Result.isSuccess(outcome)
            ? {
                ...nothing,
                last: Option.some({ reading: outcome.success, at }),
                nextAt: Option.some(DateTime.addDuration(at, period)),
              }
            : afterFailure(held, outcome.failure, at),
        );
      }).pipe(
        Effect.ensuring(
          Ref.update(state, (held) => ({ ...held, running: Option.none() })),
        ),
      );

    return Readings.of({
      ask: Effect.fn("Readings.ask")(function* (read) {
        const now = yield* DateTime.now;
        const start = yield* Effect.cached(Effect.forkIn(run(read), scope));
        const joined = Ref.modify(state, (held) => {
          if (Option.isSome(held.running)) {
            return [Effect.asSome(held.running.value), held];
          }
          const isDue =
            Option.isNone(held.nextAt) ||
            DateTime.isGreaterThanOrEqualTo(now, held.nextAt.value);
          return isDue
            ? [Effect.asSome(start), { ...held, running: Option.some(start) }]
            : [Effect.succeedNone, held];
        });
        const running = yield* Effect.uninterruptible(Effect.flatten(joined));
        const { last } = yield* Ref.get(state);
        if (Option.isNone(last) && Option.isSome(running)) {
          yield* Fiber.join(running.value);
        }
        return yield* Ref.get(state);
      }),
    });
  }),
);
