import { Option, Schema } from "effect";

/** What the board can be asked to show; a default is left out of the URL. */
export interface BoardSearch {
  readonly view?: "all";
}

const decodeView = Schema.decodeUnknownOption(Schema.Literal("all"));

/** Keeps the view when it decodes and drops it when it does not, so a stale link still opens the board. */
export const validateSearch = (
  search: Record<string, unknown>,
): BoardSearch => {
  const view = Option.getOrUndefined(decodeView(search.view));
  return view === undefined ? {} : { view };
};
