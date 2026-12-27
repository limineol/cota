import { expect, layer } from "@effect/vitest";
import { DateTime, Effect } from "effect";
import { TestClock } from "effect/testing";
import * as FakeGitHub from "#modules/pull-requests/05-tests/fakes/fake-github.ts";
import {
  minutesBefore,
  pullRequest,
  run,
  status,
} from "#modules/pull-requests/05-tests/pull-requests.ts";
import * as Harness from "#shared/05-tests/harness.ts";

const read = Effect.gen(function* () {
  const answer = yield* Harness.send("/api/pull-requests", {
    headers: { "x-cota-key": Harness.secrets.readerHubKey },
  });
  const text = yield* Harness.textOf(answer);
  expect(answer.status).toBe(200);
  expect(text).not.toContain(Harness.secrets.gitHubToken);
  const body: unknown = JSON.parse(text);
  return body;
});

const mine = pullRequest({
  number: 7,
  url: "https://github.com/acme/api/pull/7",
  base: "retry-webhooks",
  head: "back-off",
  asked: [
    { name: "reviewers", isTeam: true },
    { name: "ana", isTeam: false },
  ],
  reviewAskedAt: minutesBefore(30),
  reviewDecision: "REVIEW_REQUIRED",
  checks: [run("build", "SUCCESS"), status("approval-gate", "PENDING")],
});

layer(Harness.layer())("the pull-requests group", (it) => {
  it.effect(
    "answers the first failure when there is no reading, then the reading GitHub gives, by whose move it is, and keeps it over a later failure, with the token in no answer or log line",
    () =>
      Effect.gen(function* () {
        const fake = yield* Harness.FakeProvider.FakeProvider;
        fake.answer({ status: 401 });
        expect(yield* read).toEqual({
          configured: true,
          readAt: null,
          failure: {
            kind: "refused",
            detail: "GitHub refused the token.",
            at: DateTime.formatIso(Harness.start),
          },
          partial: false,
          pullRequests: [],
        });

        yield* TestClock.adjust("2 minutes");
        fake.answer(
          FakeGitHub.answering([
            pullRequest({
              checks: [run("build", "FAILURE")],
              wantChanges: ["bo"],
            }),
            mine,
          ]),
        );
        const first = {
          repository: "acme/api",
          title: "Retry failed webhooks",
          additions: 12,
          deletions: 3,
          updatedAt: "2026-11-11T23:00:00.000Z",
        };
        const good = {
          configured: true,
          readAt: "2026-11-12T00:02:00.000Z",
          failure: null,
          partial: false,
          pullRequests: [
            {
              ...first,
              number: 1,
              url: "https://github.com/acme/api/pull/1",
              base: "main",
              group: "fix",
              reason: "checks-failed",
              checks: "failed",
              failedChecks: ["build"],
              reviewers: [],
              reviewAskedAt: null,
              changesRequestedBy: ["bo"],
              stackedOn: null,
            },
            {
              ...first,
              number: 7,
              url: "https://github.com/acme/api/pull/7",
              base: "retry-webhooks",
              group: "others",
              reason: "review",
              checks: "passed",
              failedChecks: [],
              reviewers: ["ana", "reviewers"],
              reviewAskedAt: "2026-11-11T23:30:00.000Z",
              changesRequestedBy: [],
              stackedOn: 1,
            },
          ],
        };
        expect(yield* read).toEqual(good);

        yield* TestClock.adjust("2 minutes");
        fake.answer({ status: 502 });
        const asked = fake.seen().length;
        expect(yield* read).toEqual(good);
        yield* Harness.waitUntil(() => fake.seen().length > asked);
        yield* Effect.promise(() => Bun.sleep(50));
        expect(yield* read).toEqual({
          ...good,
          failure: {
            kind: "failed",
            detail: "GitHub answered 502.",
            at: "2026-11-12T00:04:00.000Z",
          },
        });

        const { lines } = yield* Harness.Logs;
        expect(lines().join("\n")).not.toContain(Harness.secrets.gitHubToken);
      }),
  );
});

layer(Harness.layer({ gitHub: false }))(
  "the pull-requests group of a hub with no GitHub token",
  (it) => {
    it.effect("says it is not configured and calls nobody", () =>
      Effect.gen(function* () {
        expect(yield* read).toEqual({
          configured: false,
          readAt: null,
          failure: null,
          partial: false,
          pullRequests: [],
        });
        const fake = yield* Harness.FakeProvider.FakeProvider;
        expect(fake.seen()).toEqual([]);
      }),
    );
  },
);
