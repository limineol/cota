/** The numbered pool hues, in the order automatic assignment fills them. */
export const hues = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export type Hue = (typeof hues)[number] | "ink" | "neutral";

/** Every curated hue the owner may pick for a pool, in palette order. */
export const swatches: ReadonlyArray<Hue> = [...hues, "ink", "neutral"];

/** A pool hue as the hub API sends and stores it. */
export type PoolHueWire =
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "ink"
  | "neutral";

const wireToHue: Readonly<Record<PoolHueWire, Hue>> = {
  "1": 1,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  ink: "ink",
  neutral: "neutral",
};

const hueToWire: Readonly<Record<Hue, PoolHueWire>> = {
  1: "1",
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  ink: "ink",
  neutral: "neutral",
};

/** Human-readable label for each curated hue. */
export const hueNames: Readonly<Record<Hue, string>> = {
  1: "Orange",
  2: "Blue",
  3: "Green",
  4: "Purple",
  5: "Teal",
  6: "Rose",
  7: "Indigo",
  8: "Forest",
  ink: "Ink",
  neutral: "Neutral",
};

export const parsePoolHue = (
  hue: PoolHueWire | null | undefined,
): Hue | null => (hue == null ? null : wireToHue[hue]);

export const formatPoolHue = (hue: Hue): PoolHueWire => hueToWire[hue];

const signatureHues: ReadonlyMap<string, Hue> = new Map<string, Hue>([
  ["anthropic", 1],
  ["google", 2],
  ["antigravity", 2],
  ["chatgpt", "ink"],
  ["openai", "ink"],
]);

/** The default signature hue for a provider, or `null` when it takes the next free hue. */
export const providerHue = (provider: string): Hue | null =>
  signatureHues.get(provider) ?? null;

export interface PoolForHue {
  readonly id: string;
  readonly provider: string;
  readonly hue?: PoolHueWire | Hue | null | undefined;
}

const resolveChosen = (
  hue: PoolHueWire | Hue | null | undefined,
): Hue | null => {
  if (hue == null) return null;
  if (typeof hue === "number") return hue;
  return wireToHue[hue];
};

/**
 * Each pool's hue (V18): an owner-chosen hue always wins, else the pool's
 * provider signature hue when unclaimed, else the next unused numbered hue in
 * configuration order, else `neutral`.
 */
export const poolHues = (
  pools: ReadonlyArray<string | PoolForHue>,
): ReadonlyMap<string, Hue> => {
  const entries = pools.map((pool) =>
    typeof pool === "string"
      ? { id: pool, provider: "", chosen: null }
      : {
          id: pool.id,
          provider: pool.provider,
          chosen: resolveChosen(pool.hue),
        },
  );
  const assigned = new Map<string, Hue>();
  const used = new Set<Hue>();

  for (const entry of entries) {
    if (entry.chosen !== null) {
      assigned.set(entry.id, entry.chosen);
      if (entry.chosen !== "neutral") used.add(entry.chosen);
    }
  }

  for (const entry of entries) {
    if (assigned.has(entry.id)) continue;
    const signature = providerHue(entry.provider);
    if (signature !== null && !used.has(signature)) {
      assigned.set(entry.id, signature);
      used.add(signature);
    }
  }

  const remaining = hues.filter((hue) => !used.has(hue));
  let cursor = 0;
  for (const entry of entries) {
    if (assigned.has(entry.id)) continue;
    assigned.set(entry.id, remaining[cursor] ?? "neutral");
    cursor += 1;
  }

  return assigned;
};
