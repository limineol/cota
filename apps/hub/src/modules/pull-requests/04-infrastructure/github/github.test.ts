import { expect, layer } from "@effect/vitest";
import { DateTime, Effect, Fiber, Option, Redacted } from "effect";
import { TestClock } from "effect/testing";
import { GitHub } from "#modules/pull-requests/02-application/interfaces/github.ts";
import type { PullRequest } from "#modules/pull-requests/03-domain/pull-request.ts";
import type { ReadFailure } from "#modules/pull-requests/03-domain/readings.ts";
import * as FakeGitHub from "#modules/pull-requests/05-tests/fakes/fake-github.ts";
import {
  now,
  pullRequest,
  run,
  status,
} from "#modules/pull-requests/05-tests/pull-requests.ts";
import hub from "#package.json" with { type: "json" };
import * as FakeProvider from "#shared/05-tests/fake-provider.ts";
import * as GitHubOverHttp from "./github.ts";

const token = "github-token-7c1e";

const read = Effect.gen(function* () {
  const fake = yield* FakeProvider.FakeProvider;
  yield* TestClock.setTime(DateTime.toEpochMillis(now));
  return yield* Effect.flatMap(GitHub, ({ pullRequests }) => pullRequests).pipe(
    Effect.provide(
      GitHubOverHttp.layer({
        token: Redacted.make(token),
        endpoint: `${fake.url}/graphql`,
      }),
    ),
  );
});

/** Reads GitHub answering as given, and what it was asked. */
const reading = (
  answer: Parameters<FakeProvider.FakeProvider["Service"]["answer"]>[0],
) =>
  Effect.gen(function* () {
    const fake = yield* FakeProvider.FakeProvider;
    fake.forget();
    fake.answer(answer);
    const outcome = yield* Effect.result(read);
    return { outcome, seen: [...fake.seen()] };
  });

const many = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    pullRequest({ number: index + 1, head: `branch-${index}` }),
  );

const step = 50;

/**
 * Reads pull requests whose merge state GitHub gives as `merges` says once it
 * is asked again, or all that `failing` answers then, moving the clock on until the reading ends, with the ids it
 * was asked again for and how long after the request before.
 */
const settling = (
  pullRequests: ReadonlyArray<PullRequest>,
  merges: (
    index: number,
    time: number,
  ) => Partial<Pick<PullRequest, "mergeable" | "mergeState">> | null,
  failing?: FakeProvider.Script,
) =>
  Effect.gen(function* () {
    const asked: Array<{ ids: ReadonlyArray<string>; waited: number }> = [];
    let clock = 0;
    let last = 0;
    const answer = FakeGitHub.answering(pullRequests, { merges });
    const fiber = yield* Effect.forkChild(
      reading((seen) => {
        const { query, variables } = FakeGitHub.askedOf(seen);
        const waited = clock - last;
        last = clock;
        if (variables.ids !== undefined && !query.includes("title")) {
          asked.push({ ids: variables.ids, waited });
          if (failing !== undefined) return failing;
        }
        return answer(seen);
      }),
    );
    while (fiber.pollUnsafe() === undefined) {
      yield* Effect.promise(() => Bun.sleep(5));
      clock += step;
      yield* TestClock.adjust(step);
    }
    const { outcome } = yield* Fiber.join(fiber);
    return { outcome, asked };
  });

const failureOf = (answer: FakeProvider.Script) =>
  Effect.gen(function* () {
    const { outcome } = yield* reading(answer);
    if (outcome._tag === "Success") return yield* Effect.die("it was read");
    const { kind, detail, retryAt } = outcome.failure satisfies ReadFailure;
    return {
      kind,
      detail,
      retryAt: Option.getOrNull(Option.map(retryAt, DateTime.formatIso)),
    };
  });

layer(FakeProvider.layer)("GitHub", (it) => {
  it.effect(
    "lists 100 ids a page, then asks for the details of 20 at a time, and gives every pull request as GitHub has it",
    () =>
      Effect.gen(function* () {
        const pullRequests = [
          ...many(122),
          pullRequest({
            number: 123,
            asked: [
              { name: "ana", isTeam: false },
              { name: "reviewers", isTeam: true },
              { name: null, isTeam: false },
            ],
            reviewAskedAt: now,
            wantChanges: ["ghost", "bo"],
            reviewDecision: "CHANGES_REQUESTED",
            permission: null,
            isMerging: true,
            checks: [
              run("build", "SUCCESS"),
              run("lint", null, { workflow: null, startedAt: null }),
              status("deploy", "PENDING"),
            ],
          }),
        ];
        const { outcome, seen } = yield* reading(
          FakeGitHub.answering(pullRequests),
        );
        expect(outcome).toMatchObject({
          _tag: "Success",
          success: { pullRequests, partial: false },
        });
        expect(
          seen
            .map((one) => FakeGitHub.askedOf(one).variables.ids?.length)
            .sort(),
        ).toEqual([20, 20, 20, 20, 20, 20, 3, undefined, undefined]);
      }),
  );

  it.effect("sends at most 5 requests at once", () =>
    Effect.gen(function* () {
      let running = 0;
      let most = 0;
      const answer = FakeGitHub.answering(many(200));
      yield* reading((seen) => {
        running++;
        most = Math.max(most, running);
        setTimeout(() => running--, 15);
        return { ...answer(seen), headersAfterMs: 20 };
      });
      expect(most).toBe(5);
    }),
  );

  it.effect(
    "reads the checks past the first 100, page by page and of the same commit, before it gives a pull request",
    () =>
      Effect.gen(function* () {
        const checks = Array.from({ length: 250 }, (_, index) =>
          run(`check ${index}`, index === 249 ? "FAILURE" : "SUCCESS"),
        );
        const { outcome, seen } = yield* reading(
          FakeGitHub.answering([pullRequest({ checks })]),
        );
        expect(outcome).toMatchObject({
          success: { pullRequests: [{ checks }] },
        });
        expect(
          seen.flatMap((one) => FakeGitHub.askedOf(one).variables.id ?? []),
        ).toEqual(["C_0", "C_0"]);
      }),
  );

  it.effect(
    "leaves out a pull request that is gone when its details are asked for",
    () =>
      Effect.gen(function* () {
        const { outcome } = yield* reading(
          FakeGitHub.answering(many(3), { gone: [1] }),
        );
        expect(outcome).toMatchObject({
          success: { pullRequests: [{ number: 1 }, { number: 3 }] },
        });
      }),
  );

  it.effect(
    "says a reading is partial when GitHub counts more than the 1,000 its search gives",
    () =>
      Effect.gen(function* () {
        const partial = [];
        for (const counted of [1000, 1001]) {
          const { outcome } = yield* reading(
            FakeGitHub.answering(many(1), { counted }),
          );
          partial.push(outcome._tag === "Success" && outcome.success.partial);
        }
        expect(partial).toEqual([false, true]);
      }),
  );

  it.effect("fails whole when one batch of details fails", () =>
    Effect.gen(function* () {
      const answer = FakeGitHub.answering(many(45));
      const { outcome } = yield* reading((seen) =>
        FakeGitHub.askedOf(seen).variables.ids?.length === 5
          ? { status: 502 }
          : answer(seen),
      );
      expect(outcome).toMatchObject({
        _tag: "Failure",
        failure: { kind: "failed", detail: "GitHub answered 502." },
      });
    }),
  );

  it.effect(
    "says of each pull request alone that the token may not read all its checks, on the first page or a later one, and keeps those it may",
    () =>
      Effect.gen(function* () {
        const deployed = status("deploy", "FAILURE");
        const passed = [run("build", "SUCCESS"), deployed];
        const hundreds = Array.from({ length: 250 }, (_, index) =>
          run(`check ${index}`, "SUCCESS"),
        );
        const { outcome } = yield* reading(
          FakeGitHub.answering(
            [passed, passed, hundreds, hundreds].map((checks, index) =>
              pullRequest({ number: index + 1, checks }),
            ),
            {
              refuses: (index, after) =>
                (index === 1 && after === null) ||
                (index === 2 && after === "200"),
            },
          ),
        );
        expect(outcome).toMatchObject({
          success: {
            pullRequests: [
              { number: 1, checks: passed, hasHiddenChecks: false },
              { number: 2, checks: [deployed], hasHiddenChecks: true },
              {
                number: 3,
                checks: hundreds.slice(0, 200),
                hasHiddenChecks: true,
              },
              { number: 4, checks: hundreds, hasHiddenChecks: false },
            ],
          },
        });
      }),
  );

  it.effect(
    "asks again, 2 seconds apart, whether those GitHub does not know of yet merge, until it knows, and leaves out one gone by then",
    () =>
      Effect.gen(function* () {
        const { outcome, asked } = yield* settling(
          [
            pullRequest({ number: 1 }),
            pullRequest({ number: 2, mergeable: "UNKNOWN" }),
            pullRequest({ number: 3, mergeState: "UNKNOWN" }),
            pullRequest({ number: 4, mergeable: "UNKNOWN" }),
          ],
          (index, time) => {
            if (index === 3) return null;
            if (index === 1) {
              return { mergeable: "CONFLICTING", mergeState: "DIRTY" };
            }
            return time === 2 ? { mergeState: "BEHIND" } : {};
          },
        );
        expect(outcome).toMatchObject({
          success: {
            pullRequests: [
              { number: 1, mergeable: "MERGEABLE", mergeState: "CLEAN" },
              { number: 2, mergeable: "CONFLICTING", mergeState: "DIRTY" },
              { number: 3, mergeable: "MERGEABLE", mergeState: "BEHIND" },
            ],
          },
        });
        expect(asked.map(({ ids }) => ids)).toEqual([
          ["PR_1", "PR_2", "PR_3"],
          ["PR_2"],
        ]);
        for (const { waited } of asked) {
          expect(waited).toBeGreaterThanOrEqual(2000);
        }
      }),
  );

  it.effect(
    "asks at most 3 times whether a pull request merges, and gives it as unknown after that",
    () =>
      Effect.gen(function* () {
        const { outcome, asked } = yield* settling(
          [pullRequest({ mergeable: "UNKNOWN" })],
          () => ({}),
        );
        expect(asked).toHaveLength(3);
        expect(outcome).toMatchObject({
          success: { pullRequests: [{ mergeable: "UNKNOWN" }] },
        });
      }),
  );

  it.effect("asks nothing more when GitHub knows whether each merges", () =>
    Effect.gen(function* () {
      const { seen } = yield* reading(FakeGitHub.answering(many(3)));
      expect(seen).toHaveLength(2);
    }),
  );

  it.effect("keeps a reading when it cannot ask again whether one merges", () =>
    Effect.gen(function* () {
      const { outcome } = yield* settling(
        [pullRequest({ mergeable: "UNKNOWN" })],
        () => ({}),
        { status: 502 },
      );
      expect(outcome).toMatchObject({
        success: { pullRequests: [{ mergeable: "UNKNOWN" }] },
      });
    }),
  );

  it.effect(
    "fails when a rate limit stops it asking again whether one merges, to wait for its end",
    () =>
      Effect.gen(function* () {
        const { outcome } = yield* settling(
          [pullRequest({ mergeable: "UNKNOWN" })],
          () => ({}),
          { status: 429, headers: [["retry-after", "1800"]] },
        );
        expect(outcome).toMatchObject({
          failure: { kind: "rate-limited", retryAt: { _tag: "Some" } },
        });
      }),
  );

  it.effect("tells each way GitHub fails apart, and when a limit ends", () =>
    Effect.gen(function* () {
      const limited = (
        status: number,
        headers: Readonly<Record<string, string>>,
      ) => failureOf({ status, headers: Object.entries(headers) });
      const seconds = DateTime.toEpochMillis(now) / 1000;
      const limit = "GitHub's rate limit is reached.";
      const withErrors = (type: string) =>
        failureOf(FakeGitHub.json({ data: null, errors: [{ type }] }));

      expect(yield* failureOf({ status: 401 })).toEqual({
        kind: "refused",
        detail: "GitHub refused the token.",
        retryAt: null,
      });
      expect((yield* withErrors("INSUFFICIENT_SCOPES")).kind).toBe("refused");
      expect(
        yield* limited(429, {
          "retry-after": "90",
          "x-ratelimit-reset": String(seconds + 600),
        }),
      ).toEqual({
        kind: "rate-limited",
        detail: limit,
        retryAt: "2026-11-12T00:01:30.000Z",
      });
      expect(
        yield* limited(403, {
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": String(seconds + 600),
        }),
      ).toEqual({
        kind: "rate-limited",
        detail: limit,
        retryAt: "2026-11-12T00:10:00.000Z",
      });
      expect(
        (yield* limited(429, { "retry-after": "99999999999999999999" }))
          .retryAt,
      ).toBe("2026-11-12T01:00:00.000Z");
      expect((yield* limited(403, { "retry-after": "1" })).kind).toBe(
        "rate-limited",
      );
      expect((yield* withErrors("RATE_LIMITED")).kind).toBe("rate-limited");
      expect(
        (yield* limited(403, { "x-ratelimit-remaining": "4999" })).kind,
      ).toBe("failed");
      expect(yield* withErrors("FORBIDDEN")).toEqual({
        kind: "failed",
        detail: "GitHub answered with an error.",
        retryAt: null,
      });
      expect((yield* withErrors("NOT_FOUND")).kind).toBe("failed");
      expect((yield* failureOf({ chunks: ["<html>"] })).kind).toBe(
        "unreadable",
      );
      expect(
        (yield* failureOf(FakeGitHub.json({ data: { search: {} } }))).kind,
      ).toBe("unreadable");
      expect(
        (yield* failureOf({ chunks: ['{"da'], afterwards: "fail" })).kind,
      ).toBe("unreachable");
    }),
  );

  it.effect("gives up on a request GitHub has not answered in 30 seconds", () =>
    Effect.gen(function* () {
      const fake = yield* FakeProvider.FakeProvider;
      fake.forget();
      fake.answer({ headersAfterMs: "never" });
      const fiber = yield* Effect.forkChild(Effect.flip(read));
      while (fake.seen().length === 0) {
        yield* Effect.promise(() => Bun.sleep(2));
      }
      yield* TestClock.adjust("29 seconds");
      expect(fiber.pollUnsafe()).toBeUndefined();
      yield* TestClock.adjust("1 second");
      expect(yield* Fiber.join(fiber)).toMatchObject({
        kind: "unreachable",
        detail: "GitHub did not answer within 30 seconds.",
      });
    }),
  );

  it.effect(
    "PR8: every request is a query posted to the one endpoint with the token, and a redirect is a failure, never followed",
    () =>
      Effect.gen(function* () {
        const checks = Array.from({ length: 101 }, (_, index) =>
          run(`check ${index}`, "SUCCESS"),
        );
        const { seen } = yield* reading(
          FakeGitHub.answering([pullRequest({ checks })]),
        );
        expect(seen).toHaveLength(3);
        for (const one of seen) {
          const headers = new Map(one.headers);
          expect([one.method, one.target]).toEqual(["POST", "/graphql"]);
          expect(headers.get("authorization")).toBe(`Bearer ${token}`);
          expect(headers.get("user-agent")).toBe(`cota/${hub.version}`);
          expect(FakeGitHub.askedOf(one).query).toMatch(/^query\(/);
          expect(FakeGitHub.askedOf(one).query).not.toContain("mutation");
        }
        const redirected = yield* reading({
          status: 302,
          headers: [["location", "/elsewhere"]],
        });
        expect(redirected.seen.map(({ target }) => target)).toEqual([
          "/graphql",
        ]);
        expect(redirected.outcome).toMatchObject({
          failure: { kind: "failed", detail: "GitHub answered 302." },
        });
      }),
  );
});
