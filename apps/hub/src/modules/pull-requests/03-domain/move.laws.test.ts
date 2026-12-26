import { expect, it } from "@effect/vitest";
import { Arbitrary, DateTime, Effect, Schema } from "effect";
import { TestClock } from "effect/testing";
import {
  minutesBefore,
  now,
  pullRequest,
  run,
  status,
} from "#modules/pull-requests/05-tests/pull-requests.ts";
import * as Checks from "./checks.ts";
import * as Move from "./move.ts";
import type { PullRequest } from "./pull-request.ts";

const pick = <const A>(values: ReadonlyArray<A>): Arbitrary.Arbitrary<A> =>
  Arbitrary.schema(
    Schema.Int.check(
      Schema.isBetween({ minimum: 0, maximum: values.length - 1 }),
    ),
  ).pipe(Arbitrary.map((index) => values[index] as A));

const boolean = pick([true, false]);

const day = 24 * 60;

const check = Arbitrary.all({
  isRun: pick([true, true, true, false]),
  name: pick(["build", "test", "approval-gate"]),
  workflow: pick(["CI", "Nightly", null]),
  conclusion: pick([
    null,
    "SUCCESS",
    "NEUTRAL",
    "FAILURE",
    "TIMED_OUT",
    "CANCELLED",
    "SKIPPED",
    "STALE",
  ]),
  state: pick(["SUCCESS", "PENDING", "EXPECTED", "FAILURE", "ERROR"]),
  started: pick([null, 10, 20, 30]),
}).pipe(
  Arbitrary.map(({ isRun, name, workflow, conclusion, state, started }) =>
    isRun
      ? run(name, conclusion, {
          workflow,
          startedAt: started === null ? null : minutesBefore(started),
        })
      : status(name, state),
  ),
);

const checksOf = Arbitrary.array(check, { maxLength: 8 });

const people = ["ana", "bo"] as const;

const anyPullRequest = Arbitrary.all({
  repository: pick(["acme/api", "acme/web"]),
  base: pick(["main", "one", "two"]),
  head: pick(["one", "two", "three"]),
  isCrossRepository: pick([true, false, false]),
  isDraft: pick([true, false, false]),
  age: pick([5, 60, 14 * day - 1, 14 * day, 30 * day]),
  mergeable: pick(["MERGEABLE", "MERGEABLE", "CONFLICTING", "UNKNOWN"]),
  mergeState: pick([
    "CLEAN",
    "CLEAN",
    "BEHIND",
    "BLOCKED",
    "DIRTY",
    "UNKNOWN",
    "UNSTABLE",
  ]),
  isMerging: pick([true, false, false, false]),
  permission: pick(["ADMIN", "MAINTAIN", "WRITE", "WRITE", "TRIAGE", null]),
  reviewDecision: pick([
    null,
    "APPROVED",
    "REVIEW_REQUIRED",
    "CHANGES_REQUESTED",
  ]),
  asked: Arbitrary.array(
    Arbitrary.all({ name: pick([...people, null]), isTeam: boolean }),
    { maxLength: 3 },
  ),
  wantChanges: pick([[], ["ana"], ["ana", "bo"]]),
  checks: Arbitrary.array(check, { maxLength: 3 }),
  hasHiddenChecks: pick([true, false, false, false]),
});

const pullRequests = Arbitrary.array(anyPullRequest, { maxLength: 6 }).pipe(
  Arbitrary.map((drafts) =>
    drafts.map(
      ({ age, ...fields }, index): PullRequest =>
        pullRequest({
          ...fields,
          number: index + 1,
          updatedAt: minutesBefore(age),
        }),
    ),
  ),
);

const waiting = ["approval-gate"];

const judge = (all: ReadonlyArray<PullRequest>) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(DateTime.toEpochMillis(now));
    return yield* Move.judged(all, waiting);
  });

/** The spec's table, written out apart from the code under test: every reason that holds, the first of which counts. */
const reasonsOf = (
  one: PullRequest,
): ReadonlyArray<readonly [string, string]> => {
  const { state } = Checks.together(one.checks, waiting);
  const isKnown = state === "failed" || state === "running";
  const persons = one.asked.filter(({ isTeam }) => !isTeam);
  const wanted =
    one.reviewDecision === "CHANGES_REQUESTED" ||
    (one.reviewDecision === null && one.wantChanges.length > 0);
  const again =
    one.wantChanges.length > 0 &&
    one.wantChanges.filter((who) => !persons.some(({ name }) => name === who))
      .length === 0;
  const review = one.reviewDecision === "REVIEW_REQUIRED" || (wanted && again);
  const rows: ReadonlyArray<readonly [boolean, string, string]> = [
    [
      one.mergeable === "CONFLICTING" || one.mergeState === "DIRTY",
      "conflicts",
      "fix",
    ],
    [state === "failed", "checks-failed", "fix"],
    [wanted && !again, "changes-requested", "fix"],
    [
      !["WRITE", "MAINTAIN", "ADMIN"].includes(one.permission ?? ""),
      "maintainer",
      "others",
    ],
    [one.isMerging, "merging", "others"],
    [state === "running", "checks-running", "others"],
    [
      [one.mergeable, one.mergeState].includes("UNKNOWN"),
      "merge-unknown",
      "others",
    ],
    [review && one.asked.length > 0, "review", "others"],
    [review && one.asked.length === 0, "no-reviewer", "you"],
    [one.mergeState === "BEHIND", "behind", "you"],
    [one.mergeState === "BLOCKED", "blocked", "you"],
    [one.hasHiddenChecks && !isKnown, "checks-unknown", "you"],
    [true, "ready", "you"],
  ];
  return rows.flatMap(([holds, reason, group]) =>
    holds ? [[reason, group] as const] : [],
  );
};

it.effect.prop(
  "PR1: every pull request is in exactly one group, and its group and reason are the first of the table's that hold, drafts and stale ones set aside",
  { all: pullRequests },
  ({ all }) =>
    Effect.gen(function* () {
      const judged = byNumber(yield* judge(all));
      expect([...judged.keys()].sort()).toEqual(
        all.map(({ number }) => number),
      );
      for (const one of all) {
        const [reason, group] = reasonsOf(one)[0] ?? ["", ""];
        const age =
          DateTime.toEpochMillis(now) - DateTime.toEpochMillis(one.updatedAt);
        const isStale = age >= 14 * day * 60_000;
        const keeps = group === "fix" || reason === "checks-running";
        expect(judged.get(one.number)).toMatchObject({
          group: isStale ? "stale" : one.isDraft ? "draft" : group,
          reason: one.isDraft && !keeps ? "draft" : reason,
        });
      }
    }),
  { arbitrary: { runs: 400 } },
);

/** Judged pull requests by number, which the generator makes unique. */
const byNumber = (judged: ReadonlyArray<Move.Judged>) => {
  expect(new Set(judged.map((one) => one.pullRequest.number)).size).toBe(
    judged.length,
  );
  return new Map(judged.map((one) => [one.pullRequest.number, one]));
};

it.effect.prop(
  "PR3: the order GitHub gives checks, reviewers and pull requests in changes nothing answered",
  { all: pullRequests },
  ({ all }) =>
    Effect.gen(function* () {
      const answered = (judged: ReadonlyArray<Move.Judged>) =>
        judged.map(({ pullRequest, ...rest }) => ({
          ...rest,
          number: pullRequest.number,
        }));
      const reversed = all
        .map((one) => ({
          ...one,
          checks: one.checks.toReversed(),
          asked: one.asked.toReversed(),
          wantChanges: one.wantChanges.toReversed(),
        }))
        .reverse();
      expect(answered(yield* judge(reversed))).toEqual(
        answered(yield* judge(all)),
      );
    }),
  { arbitrary: { runs: 400 } },
);

it.effect.prop(
  "PR2: a run superseded by a later one of the same workflow and name never changes the answer",
  {
    checks: checksOf,
    older: pick(["FAILURE", "SUCCESS", "CANCELLED", null]),
    newer: pick(["FAILURE", "SUCCESS", "SKIPPED", null]),
  },
  ({ checks, older, newer }) =>
    Effect.sync(() => {
      const latest = run("build", newer, { startedAt: minutesBefore(1) });
      const superseded = run("build", older, { startedAt: minutesBefore(40) });
      expect(Checks.together([...checks, superseded, latest], [])).toEqual(
        Checks.together([...checks, latest], []),
      );
    }),
);

it("PR2: a check of another workflow with the same name counts for itself", () => {
  const passed = run("build", "SUCCESS", { startedAt: minutesBefore(1) });
  const failed = run("build", "FAILURE", {
    workflow: "Nightly",
    startedAt: minutesBefore(40),
  });
  expect(Checks.together([failed, passed], [])).toEqual({
    state: "failed",
    failed: ["build"],
  });
});

it("a run that waits to start counts over the one it replaces, and one that ended without starting does not", () => {
  const passed = run("build", "SUCCESS");
  const queued = run("build", null, { startedAt: null });
  const neverStarted = run("build", "CANCELLED", { startedAt: null });
  expect(
    [queued, neverStarted].map(
      (other) => Checks.together([passed, other], []).state,
    ),
  ).toEqual(["running", "passed"]);
});

it.effect.prop(
  "PR4: a check that waits for a person never makes the checks running, and still counts when it fails",
  { checks: checksOf },
  ({ checks }) =>
    Effect.sync(() => {
      const others = checks.filter(({ name }) => name !== "approval-gate");
      const waits = status("approval-gate", "PENDING");
      expect(Checks.together([...others, waits], waiting)).toEqual(
        Checks.together(others, waiting),
      );
      expect(Checks.together([...others, waits], []).state).toMatch(
        /^(failed|running)$/,
      );
      expect(
        Checks.together(
          [...others, status("approval-gate", "FAILURE")],
          waiting,
        ).state,
      ).toBe("failed");
    }),
);

it.effect.prop(
  "PR9: a pull request whose checks the token may not all read is never said to be ready, and is what it would be without those hidden for any other reason",
  { all: pullRequests },
  ({ all }) =>
    Effect.gen(function* () {
      const withHidden = (hasHiddenChecks: boolean) =>
        judge(all.map((one) => ({ ...one, hasHiddenChecks })));
      const without = byNumber(yield* withHidden(false));
      for (const one of yield* withHidden(true)) {
        const reason = without.get(one.pullRequest.number)?.reason;
        expect(one.reason).toBe(reason === "ready" ? "checks-unknown" : reason);
      }
    }),
);

it("checks beside hidden ones still say one failed or is running, and nothing better", () => {
  const states = ["FAILURE", "PENDING", "SUCCESS"].map((state) =>
    Checks.withHidden(Checks.together([status("deploy", state)], [])),
  );
  expect([...states, Checks.withHidden(Checks.together([], []))]).toEqual([
    { state: "failed", failed: ["deploy"] },
    { state: "running", failed: [] },
    { state: "unknown", failed: [] },
    { state: "unknown", failed: [] },
  ]);
});

it.effect(
  "a pull request is stacked on the open one of its repository whose branch is its base, never on a fork's",
  () =>
    Effect.gen(function* () {
      const judged = byNumber(
        yield* judge([
          pullRequest({ number: 1, head: "one" }),
          pullRequest({ number: 2, head: "two", base: "one" }),
          pullRequest({ number: 3, base: "one", repository: "acme/web" }),
          pullRequest({ number: 4, head: "four", isCrossRepository: true }),
          pullRequest({ number: 5, head: "five", base: "four" }),
        ]),
      );
      expect(
        [1, 2, 3, 4, 5].map((number) => judged.get(number)?.stackedOn),
      ).toEqual([null, 1, null, null, null]);
    }),
);
