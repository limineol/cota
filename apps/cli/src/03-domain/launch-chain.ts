import { DateTime, Effect, Option } from "effect";

/** The variable that carries a chain of launches from one to the next: `<launches> <time of the last, in milliseconds>`. */
export const chainVariable = "COTA_LAUNCHES";

/** The most launches in a chain. A person's sessions inside sessions come nowhere near it. */
export const longestChain = 10;

/** How soon after the last a launch must come to be of its chain, so that a program started long ago starts a new one. */
export const chainGapMs = 10_000;

/**
 * The chain a launch leaves its client, or none when it would be too long: a
 * version manager's command that has lost its client's install looks the
 * client up on `PATH`, finds `cota`'s shim again, and each would start the
 * other without end.
 */
export const launched = Effect.fnUntraced(function* (
  chain: string | undefined,
) {
  const now = DateTime.toEpochMillis(yield* DateTime.now);
  const written = chain?.match(/^(\d+) (\d+)$/);
  const goesOn = Math.abs(now - Number(written?.[2])) <= chainGapMs;
  const before = goesOn ? Number(written?.[1]) : 0;
  return before >= longestChain
    ? Option.none<string>()
    : Option.some(`${before + 1} ${now}`);
});
