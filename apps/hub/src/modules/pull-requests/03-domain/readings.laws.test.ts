import { expect, it } from "@effect/vitest";
import { Arbitrary, DateTime, Duration, Effect, Option, Schema } from "effect";
import { TestClock } from "effect/testing";
import { now } from "#modules/pull-requests/05-tests/pull-requests.ts";
import * as Readings from "./readings.ts";

const second = 1000;
const minute = 60 * second;
const start = DateTime.toEpochMillis(now);

interface Outcome {
  readonly isGood: boolean;
  readonly durationMs: number;
  readonly retryAfterMs: number | null;
}

const pick = <const A>(values: ReadonlyArray<A>): Arbitrary.Arbitrary<A> =>
  Arbitrary.schema(
    Schema.Int.check(
      Schema.isBetween({ minimum: 0, maximum: values.length - 1 }),
    ),
  ).pipe(Arbitrary.map((index) => values[index] as A));

const outcomes = Arbitrary.array(
  Arbitrary.all({
    isGood: pick([true, false]),
    durationMs: pick([1, 4 * second, 25 * second]),
    retryAfterMs: pick([null, null, 0, 5 * minute, 40 * minute]),
  }),
  { minLength: 20, maxLength: 20 },
);

/** Asks as many times as given, then moves the clock as far. */
const steps = Arbitrary.array(
  Arbitrary.all({
    asks: pick([0, 1, 1, 3]),
    ms: pick([
      0,
      1,
      4 * second,
      2 * minute - 1,
      2 * minute,
      4 * minute,
      15 * minute,
    ]),
  }),
  { minLength: 10, maxLength: 30 },
);

const settle = Effect.gen(function* () {
  for (let turn = 0; turn < 40; turn++) yield* Effect.yieldNow;
});

interface Read {
  readonly at: number;
  readonly end: number;
  readonly outcome: Outcome;
}

/** What an ask answered: when, the reading by its number, and the failure by its. */
interface Answer {
  readonly askedAt: number;
  readonly answeredAt: number;
  readonly last: number | null;
  readonly failure: number | null;
}

const played = (
  given: ReadonlyArray<Outcome>,
  scene: ReadonlyArray<{ readonly asks: number; readonly ms: number }>,
) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(start);
    const readings = yield* Readings.Readings;
    const reads: Array<Read> = [];
    const answers: Array<Answer> = [];
    let running = 0;
    let mostRunning = 0;
    const clock = Effect.map(DateTime.now, DateTime.toEpochMillis);
    const read = Effect.gen(function* () {
      const number = reads.length;
      const outcome = given[number] ?? {
        isGood: true,
        durationMs: 0,
        retryAfterMs: null,
      };
      const at = yield* clock;
      const end = at + outcome.durationMs;
      reads.push({ at, end, outcome });
      mostRunning = Math.max(mostRunning, ++running);
      yield* Effect.sleep(Duration.millis(outcome.durationMs));
      running--;
      if (outcome.isGood) {
        return { pullRequests: [], partial: number % 2 === 1 };
      }
      return yield* new Readings.ReadFailure({
        kind: "failed",
        detail: `read ${number}`,
        retryAt: Option.map(Option.fromNullOr(outcome.retryAfterMs), (ms) =>
          DateTime.makeUnsafe(end + ms),
        ),
      });
    });
    const ask = Effect.gen(function* () {
      const askedAt = yield* clock;
      const { last, failure } = yield* readings.ask(read);
      const endedAt = (at: DateTime.Utc, isGood: boolean) =>
        reads.findLastIndex(
          (one) =>
            one.end === DateTime.toEpochMillis(at) &&
            one.outcome.isGood === isGood,
        );
      answers.push({
        askedAt,
        answeredAt: yield* clock,
        last: Option.getOrNull(Option.map(last, ({ at }) => endedAt(at, true))),
        failure: Option.getOrNull(
          Option.map(failure, ({ at }) => endedAt(at, false)),
        ),
      });
    });
    for (const { asks, ms } of scene) {
      for (let one = 0; one < asks; one++) yield* Effect.forkChild(ask);
      yield* settle;
      yield* TestClock.adjust(Duration.millis(ms));
      yield* settle;
    }
    yield* TestClock.adjust("1 minute");
    yield* settle;
    return { reads, answers, mostRunning };
  }).pipe(Effect.provide(Readings.layer));

/** When the reading after these may start, as the spec says: 2 minutes after a good one, and after the nth failure in a row 2 minutes doubled n - 1 times, at most 15, and never before the limit ends. */
const nextAfter = (reads: ReadonlyArray<Read>): number => {
  const last = reads.at(-1);
  if (last === undefined) return start;
  if (last.outcome.isGood) return last.end + 2 * minute;
  const inARow =
    reads.length - 1 - reads.findLastIndex(({ outcome }) => outcome.isGood);
  return (
    last.end +
    Math.max(
      Math.min(15 * minute, 2 * minute * 2 ** (inARow - 1)),
      last.outcome.retryAfterMs ?? 0,
    )
  );
};

const runs = { arbitrary: { runs: 200 } };

it.effect.prop(
  "PR6: however many ask at once, one reading runs, and none starts before the last one's 2 minutes, its backoff or its rate limit end, while the first ask after does start one",
  { given: outcomes, scene: steps },
  ({ given, scene }) =>
    Effect.gen(function* () {
      const { reads, answers, mostRunning } = yield* played(given, scene);
      expect(mostRunning).toBeLessThanOrEqual(1);
      reads.forEach((read, index) => {
        const due = nextAfter(reads.slice(0, index));
        const asked = answers
          .map(({ askedAt }) => askedAt)
          .filter((at) => at >= due);
        expect(read.at).toBe(Math.min(...asked));
      });
      const due = nextAfter(reads);
      expect(answers.filter(({ askedAt }) => askedAt >= due)).toEqual([]);
    }),
  runs,
);

it.effect.prop(
  "PR7: once there is a good reading asking never waits, and a failure never removes it",
  { given: outcomes, scene: steps },
  ({ given, scene }) =>
    Effect.gen(function* () {
      const { reads, answers } = yield* played(given, scene);
      for (const answer of answers) {
        const ended = reads.filter(({ end }) => end <= answer.answeredAt);
        const lastGood = ended.findLastIndex(({ outcome }) => outcome.isGood);
        expect(answer.last).toBe(lastGood === -1 ? null : lastGood);
        expect(answer.failure).toBe(
          ended.length - 1 > lastGood ? ended.length - 1 : null,
        );
        const isRead = reads.some(
          ({ end, outcome }) => outcome.isGood && end <= answer.askedAt,
        );
        if (isRead) expect(answer.answeredAt).toBe(answer.askedAt);
        else {
          expect([null, ...reads.map(({ end }) => end)]).toContain(
            answer.answeredAt === answer.askedAt ? null : answer.answeredAt,
          );
        }
      }
    }),
  runs,
);

it.effect(
  "PR6: after one to five failures in a row the next reading waits 2, 4, 8, 15 and 15 minutes",
  () =>
    Effect.gen(function* () {
      const failing = Array.from({ length: 6 }, () => ({
        isGood: false,
        durationMs: 0,
        retryAfterMs: null,
      }));
      const everyMinute = Array.from({ length: 45 }, () => ({
        asks: 1,
        ms: minute,
      }));
      const { reads } = yield* played(failing, everyMinute);
      expect(reads.map(({ at }) => (at - start) / minute)).toEqual([
        0, 2, 6, 14, 29, 44,
      ]);
    }),
);
