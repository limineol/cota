import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";
import * as LaunchChain from "./launch-chain.ts";

/** How many launches of a chain are let through, each this long after the one before. */
const launchesEvery = (gapMs: number, most: number) => {
  let chain: string | undefined;
  for (let launches = 0; launches < most; launches++) {
    const next = LaunchChain.launchedAt(chain, 1_000_000 + launches * gapMs);
    if (Option.isNone(next)) return launches;
    chain = next.value;
  }
  return most;
};

describe("a chain of launches", () => {
  it("ends at its longest when each launch starts the next at once", () => {
    expect(launchesEvery(100, 50)).toBe(LaunchChain.longestChain);
  });

  it("starts again after a pause, so sessions started from old ones are never refused", () => {
    expect(launchesEvery(LaunchChain.chainGapMs + 1, 50)).toBe(50);
  });

  it("starts anew from a value it did not write", () => {
    expect(LaunchChain.launchedAt("many", 5)).toEqual(Option.some("1 5"));
  });
});
