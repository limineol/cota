import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Option, Schema } from "effect";
import { TestClock } from "effect/testing";
import * as Activities from "#modules/request-log/05-tests/activity.ts";
import * as Sessions from "#modules/request-log/05-tests/sessions.ts";
import { fieldOf, stringOf } from "#shared/03-domain/conversation.ts";
import { compareText } from "#shared/03-domain/text.ts";
import * as Activity from "./activity.ts";
import type { Roled } from "./request-role.ts";
import type { SessionRequest, StoredContent } from "./session.ts";

/** The asking tools of the sessions spec's Asking tools, by protocol. */
const askingTools: Readonly<Record<string, ReadonlyArray<string>>> = {
  "anthropic-messages": [
    "AskUserQuestion",
    "ExitPlanMode",
    "mcp__t3-code__request_secret",
  ],
  "chatgpt-codex": ["request_user_input"],
};

const Json = Schema.fromJsonString(Schema.Json);

/** Whether the last tool call of a request's output names an asking tool of its protocol, read as the spec's table says. */
const asksByTheSpec = (
  protocol: string,
  item: Option.Option<StoredContent>,
): boolean => {
  if (Option.isNone(item)) return false;
  const json = Option.getOrNull(Schema.decodeOption(Json)(item.value.content));
  const names = askingTools[protocol] ?? [];
  if (protocol === "anthropic-messages") {
    const blocks = fieldOf(json, "content");
    const call = (Array.isArray(blocks) ? blocks : [])
      .filter((block) => stringOf(block, "type") === "tool_use")
      .at(-1);
    return call !== undefined && names.includes(stringOf(call, "name"));
  }
  return (
    protocol === "chatgpt-codex" &&
    item.value.type === "function_call" &&
    names.includes(stringOf(json, "name"))
  );
};

const ended = (request: SessionRequest) =>
  DateTime.toEpochMillis(request.startedAt) + request.durationMs;

const latestOf = (requests: ReadonlyArray<SessionRequest>) =>
  [...requests]
    .sort(
      (one, other) =>
        ended(one) - ended(other) ||
        DateTime.toEpochMillis(one.startedAt) -
          DateTime.toEpochMillis(other.startedAt) ||
        compareText(one.id, other.id),
    )
    .at(-1);

const activityAt = (
  roled: ReadonlyArray<Roled>,
  lastOutputs: ReadonlyMap<string, Option.Option<StoredContent>>,
  now: number,
) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(now);
    return yield* Activity.activityOf(
      roled,
      (request) => lastOutputs.get(request.id) ?? Option.none(),
    );
  });

describe("a session's activity", () => {
  it.effect.prop(
    "TK8: a session is asked you exactly when it is not idle and its latest main request is ok and its last tool call names an asking tool of its protocol",
    { session: Activities.activeSession },
    ({ session: { roled, lastOutputs, now } }) =>
      Effect.gen(function* () {
        const activity = yield* activityAt(roled, lastOutputs, now);
        const latest = latestOf(roled.map(({ request }) => request));
        const main = latestOf(
          roled
            .filter(({ requestRole }) => requestRole === "main")
            .map(({ request }) => request),
        );
        const idle =
          latest === undefined || now - ended(latest) >= 24 * 60 * 60_000;

        expect(activity === "asked").toBe(
          !idle &&
            main !== undefined &&
            main.outcome === "ok" &&
            asksByTheSpec(
              main.protocol,
              lastOutputs.get(main.id) ?? Option.none(),
            ),
        );
      }),
    { arbitrary: { runs: 1000 } },
  );

  it.effect.prop(
    "TK7: a session's activity is the same for its requests given in any order",
    { session: Activities.activeSession, keys: Sessions.shuffleKeys },
    ({ session: { roled, lastOutputs, now }, keys }) =>
      Effect.gen(function* () {
        const given = yield* activityAt(roled, lastOutputs, now);
        const shuffled = yield* activityAt(
          Sessions.shuffled(roled, keys),
          lastOutputs,
          now,
        );

        expect(shuffled).toBe(given);
      }),
    { arbitrary: { runs: 1000 } },
  );

  it.effect("TK7: a session with no request is idle", () =>
    Effect.gen(function* () {
      expect(yield* activityAt([], new Map(), 0)).toBe("idle");
    }),
  );
});
