import { expect, it } from "@effect/vitest";
import { Arbitrary, Schema } from "effect";
import {
  arranged,
  type Group,
  type Item,
  keyOf,
  ownersOf,
  type View,
} from "./pull-requests.ts";

const int = (minimum: number, maximum: number) =>
  Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum, maximum })));

const pick = <const A>(choices: ReadonlyArray<A>) =>
  int(0, choices.length - 1).pipe(
    Arbitrary.map((index) => choices[index] as A),
  );

/** Pull requests of two repositories stacked on any of the same numbers, themselves, each other and none that is there among them. */
const itemsOf = Arbitrary.array(
  Arbitrary.all({
    repository: pick(["acme/api", "zenith/web"]),
    group: pick<Group>(["you", "you", "fix", "others", "draft", "stale"]),
    stackedOn: pick([null, null, 1, 2, 3, 4, 5, 6, 99]),
  }),
  { maxLength: 9 },
).pipe(
  Arbitrary.map((drafts) =>
    drafts.map((draft, index): Item => ({ ...draft, number: index + 1 })),
  ),
);

const views: Record<View, ReadonlyArray<Group>> = {
  now: ["you", "fix", "others"],
  drafts: ["draft"],
  stale: ["stale"],
};

it.prop(
  "PR5: every pull request of a view is drawn once, in its group, right under the stack it is on, however they are stacked",
  [itemsOf, pick<View>(["now", "drafts", "stale"])],
  ([items, view]) => {
    const groups = arranged(items, view);
    expect(groups.map(({ group }) => group)).toEqual(
      views[view].filter((group) => items.some((item) => item.group === group)),
    );
    for (const { group, rows } of groups) {
      const drawn = rows.map(({ item }) => keyOf(item));
      const here = items.filter((item) => item.group === group).map(keyOf);
      expect([...drawn].sort()).toEqual([...here].sort());
      rows.forEach(({ item, under }, index) => {
        const base = `${item.repository}#${item.stackedOn}`;
        if (under) expect(drawn.slice(0, index)).toContain(base);
        else if (here.includes(base)) {
          expect(drawn.slice(0, index)).not.toContain(base);
        }
      });
      expect(rows[0]?.under).toBe(false);
    }
  },
  { arbitrary: { runs: 500 } },
);

it("draws a group in the hub's order, each stack under its first, and a circle from the one that comes first", () => {
  const item = (number: number, stackedOn: number | null): Item => ({
    repository: "acme/api",
    group: "you",
    number,
    stackedOn,
  });
  const drawn = (items: ReadonlyArray<Item>) =>
    arranged(items, "now").flatMap(({ rows }) =>
      rows.map((row) => `${row.under ? ">" : ""}${row.item.number}`),
    );
  expect(
    drawn([item(5, 4), item(9, null), item(4, 2), item(2, null), item(3, 2)]),
  ).toEqual(["9", "2", ">4", ">5", ">3"]);
  expect(drawn([item(1, 3), item(2, 1), item(3, 2), item(4, null)])).toEqual([
    "1",
    ">2",
    ">3",
    "4",
  ]);
});

it("counts each owner's pull requests, the most first", () => {
  const of = (repository: string, number: number): Item => ({
    repository,
    number,
    group: "you",
    stackedOn: null,
  });
  expect(
    ownersOf([of("zenith/web", 1), of("acme/api", 2), of("acme/web", 3)]),
  ).toEqual([
    { owner: "acme", count: 2 },
    { owner: "zenith", count: 1 },
  ]);
});
