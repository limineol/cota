import { Option, Schema } from "effect";

/** What the pull requests can be asked to show; a default is left out of the URL. */
export interface PullRequestsSearch {
  readonly view?: "drafts" | "stale";
  readonly owner?: ReadonlyArray<string>;
}

const decodeView = Schema.decodeUnknownOption(
  Schema.Literals(["drafts", "stale"]),
);

export const validateSearch = (
  search: Record<string, unknown>,
): PullRequestsSearch => {
  const view = Option.getOrUndefined(decodeView(search.view));
  const owner = [search.owner]
    .flat()
    .filter((each): each is string => typeof each === "string");
  return {
    ...(view === undefined ? {} : { view }),
    ...(owner.length === 0 ? {} : { owner }),
  };
};
