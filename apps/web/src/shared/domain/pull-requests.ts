/** Whose move a pull request is, or why it is set aside, as the API writes it. */
export type Group = "you" | "fix" | "others" | "draft" | "stale";

export type View = "now" | "drafts" | "stale";

/** What the pull requests screen reads of one to place it. */
export interface Item {
  readonly repository: string;
  readonly number: number;
  readonly group: Group;
  readonly stackedOn: number | null;
}

/** A view's groups, in the order they are drawn. */
const groupsOf: Record<View, ReadonlyArray<Group>> = {
  now: ["you", "fix", "others"],
  drafts: ["draft"],
  stale: ["stale"],
};

/** The user or organization a repository is of: `acme` of `acme/api`. */
export const ownerOf = ({ repository }: Pick<Item, "repository">) =>
  repository.split("/")[0] ?? repository;

/** A repository's name without its owner: `api` of `acme/api`. */
export const nameOf = ({ repository }: Pick<Item, "repository">) =>
  repository.split("/")[1] ?? repository;

export const keyOf = ({
  repository,
  number,
}: Pick<Item, "repository" | "number">) => `${repository}#${number}`;

/** The owners of some pull requests with how many each has, the most first, ties by name. */
export const ownersOf = (
  items: ReadonlyArray<Item>,
): ReadonlyArray<{ readonly owner: string; readonly count: number }> => {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(ownerOf(item), (counts.get(ownerOf(item)) ?? 0) + 1);
  }
  return [...counts]
    .map(([owner, count]) => ({ owner, count }))
    .sort((a, b) => b.count - a.count || (a.owner < b.owner ? -1 : 1));
};

/** A pull request as a row; `under` when it is stacked on the one it is drawn beneath. */
export interface Row<I extends Item> {
  readonly item: I;
  readonly under: boolean;
}

/**
 * One group's pull requests in the order given, each followed by those
 * stacked on it. Where they are stacked in a circle, the first given leads.
 */
const stacked = <I extends Item>(
  items: ReadonlyArray<I>,
): ReadonlyArray<Row<I>> => {
  const byKey = new Map(items.map((item) => [keyOf(item), item]));
  const baseOf = (item: I) =>
    item.stackedOn === null
      ? undefined
      : byKey.get(
          keyOf({ repository: item.repository, number: item.stackedOn }),
        );
  const drawn = new Set<I>();
  const withStack = (item: I, under: boolean): ReadonlyArray<Row<I>> => {
    if (drawn.has(item)) return [];
    drawn.add(item);
    return [
      { item, under },
      ...items
        .filter((other) => baseOf(other) === item)
        .flatMap((other) => withStack(other, true)),
    ];
  };
  const leads = (item: I) => {
    const passed = new Set<I>();
    let base = baseOf(item);
    while (base !== undefined && base !== item && !passed.has(base)) {
      passed.add(base);
      base = baseOf(base);
    }
    if (base === undefined) return passed.size === 0;
    return (
      base === item &&
      items.find((one) => one === item || passed.has(one)) === item
    );
  };
  return items.filter(leads).flatMap((item) => withStack(item, false));
};

/** A view's groups that hold a pull request, each with its rows in the hub's order, newest change first (PR5). */
export const arranged = <I extends Item>(
  items: ReadonlyArray<I>,
  view: View,
): ReadonlyArray<{
  readonly group: Group;
  readonly rows: ReadonlyArray<Row<I>>;
}> =>
  groupsOf[view].flatMap((group) => {
    const rows = stacked(items.filter((item) => item.group === group));
    return rows.length === 0 ? [] : [{ group, rows }];
  });
