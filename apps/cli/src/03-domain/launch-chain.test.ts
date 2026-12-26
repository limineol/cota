import { describe, expect, it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { TestClock } from "effect/testing";
import * as LaunchChain from "./launch-chain.ts";

/** How many launches of a chain are let through, each this long after the one before. */
const launchesEvery = Effect.fnUntraced(function* (
  gapMs: number,
  most: number,
) {
  let chain: string | undefined;
  for (let launches = 0; launches < most; launches++) {
    const next = yield* LaunchChain.launched(chain);
    if (Option.isNone(next)) return launches;
    chain = next.value;
    yield* TestClock.adjust(gapMs);
  }
  return most;
});

describe("a chain of launches", () => {
  it.effect(
    "ends at its longest when each launch starts the next at once",
    () =>
      Effect.gen(function* () {
        expect(yield* launchesEvery(100, 50)).toBe(LaunchChain.longestChain);
      }),
  );

  it.effect(
    "starts again after a pause, so sessions started from old ones are never refused",
    () =>
      Effect.gen(function* () {
        expect(yield* launchesEvery(LaunchChain.chainGapMs + 1, 50)).toBe(50);
      }),
  );

  it.effect("starts anew from a value it did not write", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(5);
      expect(yield* LaunchChain.launched("many")).toEqual(Option.some("1 5"));
    }),
  );
});
