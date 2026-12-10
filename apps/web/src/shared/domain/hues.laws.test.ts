import { describe, expect, it } from "@effect/vitest";
import { Arbitrary, Schema } from "effect";
import {
  formatPoolHue,
  type Hue,
  hues,
  parsePoolHue,
  poolHues,
  swatches,
} from "./hues.ts";

const plainPools = Arbitrary.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 20 })),
).pipe(
  Arbitrary.map((count) =>
    Array.from({ length: count }, (_, index) => `pool-${index}`),
  ),
);

const expectedSignatureHues: Readonly<Record<string, Hue>> = {
  anthropic: 1,
  google: 2,
  antigravity: 2,
  chatgpt: "ink",
  openai: "ink",
};

const providers = [
  "anthropic",
  "google",
  "antigravity",
  "chatgpt",
  "openai",
  "opencode-go",
  "zai",
  "ollama",
] as const;

const wireHues = Schema.Literals([
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "ink",
  "neutral",
]);

const configuredPools = Arbitrary.array(
  Arbitrary.all({
    provider: Arbitrary.schema(Schema.Literals(providers)),
    hue: Arbitrary.schema(Schema.NullOr(wireHues)),
  }),
  { maxLength: 16 },
).pipe(
  Arbitrary.map((items) =>
    items.map((item, index) => ({
      id: `pool-${index}`,
      provider: item.provider,
      hue: item.hue,
    })),
  ),
);

describe("pool hues", () => {
  it.prop(
    "V18: pools with no chosen hue and no signature provider take the numbered hues in order, one each, and pools beyond the set are neutral",
    { pools: plainPools },
    ({ pools }) => {
      const given = poolHues(pools);
      expect(pools.map((pool) => given.get(pool))).toEqual(
        pools.map((_, index) =>
          index < hues.length ? hues[index] : "neutral",
        ),
      );
    },
  );

  it.prop(
    "V18: an owner-chosen hue always wins, unassigned pools take their provider's unclaimed signature hue first and then remaining numbered hues without colliding, and overflow is neutral",
    { pools: configuredPools },
    ({ pools }) => {
      const given = poolHues(pools);
      const claimed = new Set<Hue>();

      for (const pool of pools) {
        const chosen = parsePoolHue(pool.hue);
        if (chosen !== null) {
          expect(given.get(pool.id)).toBe(chosen);
          if (chosen !== "neutral") claimed.add(chosen);
        }
      }

      const automaticAssigned = new Set<Hue>();
      for (const pool of pools) {
        if (pool.hue != null) continue;
        const hue = given.get(pool.id);
        expect(hue).toBeDefined();
        if (hue === undefined) continue;
        if (hue !== "neutral") {
          expect(claimed.has(hue)).toBe(false);
          expect(automaticAssigned.has(hue)).toBe(false);
          automaticAssigned.add(hue);
        }
      }

      const firstUnassignedOfSignature = new Map<Hue, string>();
      for (const pool of pools) {
        if (pool.hue != null) continue;
        const sig = expectedSignatureHues[pool.provider] ?? null;
        if (sig === null || claimed.has(sig)) continue;
        if (!firstUnassignedOfSignature.has(sig)) {
          firstUnassignedOfSignature.set(sig, pool.id);
        }
      }
      for (const [sig, poolId] of firstUnassignedOfSignature) {
        expect(given.get(poolId)).toBe(sig);
      }

      const allNumberedTaken = hues.every(
        (hue) => claimed.has(hue) || automaticAssigned.has(hue),
      );
      for (const pool of pools) {
        if (pool.hue == null && given.get(pool.id) === "neutral") {
          expect(allNumberedTaken).toBe(true);
        }
      }
    },
  );

  it("assigns signature hues to Anthropic (orange), Google/Antigravity (blue) and ChatGPT/OpenAI (ink), and respects owner overrides without collisions", () => {
    const base = poolHues([
      { id: "antigravity", provider: "google", hue: null },
      { id: "chatgpt", provider: "chatgpt", hue: null },
      { id: "personal", provider: "anthropic", hue: null },
      { id: "local", provider: "ollama", hue: null },
    ]);
    expect(Object.fromEntries(base)).toEqual({
      antigravity: 2,
      chatgpt: "ink",
      personal: 1,
      local: 3,
    });

    const overridden = poolHues([
      { id: "antigravity", provider: "google", hue: null },
      { id: "chatgpt", provider: "chatgpt", hue: null },
      { id: "gold", provider: "anthropic", hue: null },
      { id: "personal", provider: "anthropic", hue: "1" },
    ]);
    expect(Object.fromEntries(overridden)).toEqual({
      antigravity: 2,
      chatgpt: "ink",
      gold: 3,
      personal: 1,
    });
  });

  it("round-trips every curated swatch through its wire representation", () => {
    expect(swatches.map((hue) => parsePoolHue(formatPoolHue(hue)))).toEqual(
      swatches,
    );
    expect(parsePoolHue(null)).toBeNull();
  });
});
