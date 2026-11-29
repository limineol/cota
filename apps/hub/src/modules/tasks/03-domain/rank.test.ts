import { describe, expect, it } from "@effect/vitest";
import { Arbitrary, Effect, Schema } from "effect";
import { compareText } from "#shared/03-domain/text.ts";
import { between } from "./rank.ts";

const Insert = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: 1_000 }),
);

describe("ranks", () => {
  it.effect.prop(
    "a rank put anywhere in a list falls strictly between its neighbours, and never ends in 0",
    { inserts: Arbitrary.array(Arbitrary.schema(Insert), { maxLength: 200 }) },
    ({ inserts }) =>
      Effect.sync(() => {
        const ranks: Array<string> = [];
        for (const insert of inserts) {
          const at = insert % (ranks.length + 1);
          ranks.splice(
            at,
            0,
            between(ranks[at - 1] ?? null, ranks[at] ?? null),
          );
        }
        const sorted = [...ranks].sort(compareText);
        expect(ranks).toEqual(sorted);
        expect(new Set(ranks).size).toBe(ranks.length);
        expect(
          ranks.filter((rank) => rank === "" || rank.endsWith("0")),
        ).toEqual([]);
      }),
    { arbitrary: { runs: 300 } },
  );

  it("puts a rank between two that differ in their last digit only, and after one that ends in z", () => {
    expect([
      between(null, null),
      between("i", null),
      between(null, "i"),
      between("1", "2"),
      between("1z", "2"),
      between(null, "01"),
      between("zz", null),
    ]).toEqual(["i", "r", "9", "1i", "1zi", "00i", "zzi"]);
  });
});
