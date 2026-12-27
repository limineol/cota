import { Schema } from "effect";

/** The palette hues a pool may take (`docs/specs/dashboard/spec.md`, Pool hues). */
export const hues = [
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
] as const;

export const PoolHue = Schema.Literals(hues);
export type PoolHue = typeof PoolHue.Type;

/** A pool that has no owner-chosen hue to remove. */
export class NoPoolHue extends Schema.TaggedError<
  NoPoolHue,
  { readonly brand: unique symbol }
>()("NoPoolHue", { pool: Schema.String }) {}
