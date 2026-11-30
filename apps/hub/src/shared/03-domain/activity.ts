import { Schema } from "effect";

/** What a session is doing (`docs/specs/tasks/spec.md`, Activity), as the API writes it. */
export const Activity = Schema.Literals([
  "asked",
  "your-turn",
  "working",
  "stalled",
  "idle",
]);
export type Activity = typeof Activity.Type;
