import { Option, Schema } from "effect";

/** What the board can be asked to show; a default is left out of the URL. */
export interface BoardSearch {
  readonly view?: "all";
  readonly closed?: "in-place";
}

const decodeView = Schema.decodeUnknownOption(Schema.Literal("all"));
const decodeClosed = Schema.decodeUnknownOption(Schema.Literal("in-place"));

/** Keeps each parameter that decodes and drops one that does not, so a stale link still opens the board. */
export const validateSearch = (
  search: Record<string, unknown>,
): BoardSearch => {
  const view = Option.getOrUndefined(decodeView(search.view));
  const closed = Option.getOrUndefined(decodeClosed(search.closed));
  return {
    ...(view === undefined ? {} : { view }),
    ...(closed === undefined ? {} : { closed }),
  };
};
