import { DateTime, Duration, Effect, Option, Schema } from "effect";
import { fieldOf, stringOf } from "#shared/03-domain/conversation.ts";
import type { Roled } from "./request-role.ts";
import { byStart, type SessionRequest, type StoredContent } from "./session.ts";
import type { StoredProtocol } from "./stored-protocol.ts";

/** What a session is doing (`docs/specs/tasks/spec.md`, Activity), as the API writes it. */
export const Activity = Schema.Literals([
  "asked",
  "your-turn",
  "working",
  "stalled",
  "idle",
]);
export type Activity = typeof Activity.Type;

/** A session whose latest request ended this long ago or more is idle. */
const idleAfter = Duration.hours(24);

/** A session whose latest request ended less than this long ago is working. */
const workingWithin = Duration.minutes(10);

/** The tools a client's model calls to wait for the owner's answer, per protocol (`docs/specs/sessions/spec.md`, Asking tools). */
const askingTools: Partial<Record<StoredProtocol, ReadonlyArray<string>>> = {
  "anthropic-messages": [
    "AskUserQuestion",
    "ExitPlanMode",
    "mcp__t3-code__request_secret",
  ],
  "chatgpt-codex": ["request_user_input"],
};

/** When a request ended: its start plus its duration. */
const endOf = (request: SessionRequest): number =>
  DateTime.toEpochMillis(request.startedAt) + request.durationMs;

/** By when each ended, then by when each started, then by id. */
const byEnd = (one: SessionRequest, other: SessionRequest): number =>
  endOf(one) - endOf(other) || byStart(one, other);

const latestOf = (
  requests: ReadonlyArray<SessionRequest>,
): Option.Option<SessionRequest> =>
  Option.fromUndefinedOr(
    requests.reduce<SessionRequest | undefined>(
      (latest, each) =>
        latest === undefined || byEnd(each, latest) > 0 ? each : latest,
      undefined,
    ),
  );

/** `m`: the session's latest request whose role is `main`, by when each ended. */
export const latestMainOf = (
  roled: ReadonlyArray<Roled>,
): Option.Option<SessionRequest> =>
  latestOf(
    roled
      .filter(({ requestRole }) => requestRole === "main")
      .map(({ request }) => request),
  );

const Json = Schema.fromJsonString(Schema.Json);

const parsed = (item: StoredContent): Schema.Json =>
  Option.getOrNull(Schema.decodeOption(Json)(item.content));

/** The `tool_use` blocks of an `anthropic-messages` output item, in order. */
const toolUsesOf = (item: StoredContent): ReadonlyArray<Schema.Json> => {
  const content = fieldOf(parsed(item), "content");
  return Array.isArray(content)
    ? content.filter((block) => stringOf(block, "type") === "tool_use")
    : [];
};

/** Whether the last tool call of an output, read from its last item, names an asking tool of its protocol. */
const asks = (
  protocol: StoredProtocol,
  lastOutput: Option.Option<StoredContent>,
): boolean => {
  const tools = askingTools[protocol] ?? [];
  if (Option.isNone(lastOutput)) return false;
  const item = lastOutput.value;
  switch (protocol) {
    case "anthropic-messages": {
      const last = toolUsesOf(item).at(-1);
      return last !== undefined && tools.includes(stringOf(last, "name"));
    }
    case "chatgpt-codex":
      return (
        item.type === "function_call" &&
        tools.includes(stringOf(parsed(item), "name"))
      );
    default:
      return false;
  }
};

/** Whether a request's output ended the turn, read from its stop reason and its last output item. */
const endedTurn = (
  request: SessionRequest,
  lastOutput: Option.Option<StoredContent>,
): boolean => {
  switch (request.protocol) {
    case "anthropic-messages":
      return request.stopReason === "end_turn";
    case "chatgpt-codex":
      return Option.exists(
        lastOutput,
        (item) =>
          item.type === "message" &&
          stringOf(parsed(item), "phase") === "final_answer",
      );
    default:
      return false;
  }
};

/**
 * A session's activity from its requests and the hub's clock: the first of
 * idle, asked you, your turn, working and stalled that holds (TK7), asked you
 * only by an asking tool's name (TK8). `lastOutputOf` gives the last output
 * item of the session's latest main request.
 */
export const activityOf = Effect.fn("Activity.activityOf")(function* (
  roled: ReadonlyArray<Roled>,
  lastOutputOf: (request: SessionRequest) => Option.Option<StoredContent>,
): Effect.fn.Return<Activity> {
  const now = DateTime.toEpochMillis(yield* DateTime.now);
  const latest = latestOf(roled.map(({ request }) => request));
  if (Option.isNone(latest)) return "idle";
  const since = now - endOf(latest.value);
  if (since >= Duration.toMillis(idleAfter)) return "idle";
  const main = Option.filter(
    latestMainOf(roled),
    ({ outcome }) => outcome === "ok",
  );
  if (Option.isSome(main)) {
    const lastOutput = lastOutputOf(main.value);
    if (asks(main.value.protocol, lastOutput)) return "asked";
    if (endedTurn(main.value, lastOutput)) return "your-turn";
  }
  if (since < Duration.toMillis(workingWithin)) return "working";
  return "stalled";
});
