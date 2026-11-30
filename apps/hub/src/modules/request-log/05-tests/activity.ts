import { Arbitrary, DateTime, Option, type Schema } from "effect";
import type { PricedRequest } from "#modules/request-log/02-application/interfaces/requests.repository.ts";
import type { RequestRole } from "#modules/request-log/03-domain/request-role.ts";
import type {
  SessionRequest,
  StoredContent,
} from "#modules/request-log/03-domain/session.ts";
import type { StoredProtocol } from "#modules/request-log/03-domain/stored-protocol.ts";
import type * as Request from "#shared/03-domain/request.entity.ts";
import { digestOf, idOf, int, pick, sessionLog, start } from "./sessions.ts";
import { span } from "./traffic.ts";

const minute = 60_000;
const hours = 60 * minute;

/** When a request starts and how long it lasts: a minute apart over 40 minutes, lasting long enough to end after later ones. */
const durations = pick([
  0,
  0,
  1_000,
  minute - 1,
  minute,
  90_000,
  5 * minute,
  20 * minute,
]);

const timing = Arbitrary.all({ minute: int(0, 40), durationMs: durations });

/** How long after a request ended the clock reads: before it, just under, at and just over 10 minutes and 24 hours, and days after. */
const sinceEnd = pick([
  -minute,
  0,
  1,
  10 * minute - 1,
  10 * minute,
  10 * minute + 1,
  24 * hours - 1,
  24 * hours,
  24 * hours + 1,
  72 * hours,
]);

/**
 * A request log of `sessionLog`'s shapes whose requests start within 40
 * minutes and often end out of their order, and an instant of the clock
 * around when one of them ended.
 */
export const activityLog = (maxLength: number) =>
  Arbitrary.all({
    log: sessionLog(maxLength),
    timings: Arbitrary.array(timing, {
      minLength: maxLength,
      maxLength,
    }),
    anchor: int(0, maxLength - 1),
    since: sinceEnd,
  }).pipe(
    Arbitrary.map(({ log, timings, anchor, since }) => {
      const timed = log.map(
        ({ request, cost }, index): PricedRequest<Request.ForwardedRequest> => {
          const each = timings[index] ?? { minute: 0, durationMs: 0 };
          return {
            request: {
              ...request,
              startedAt: DateTime.makeUnsafe(
                span.to - hours + each.minute * minute,
              ),
              durationMs: each.durationMs,
            },
            cost,
          };
        },
      );
      const ended = timed[anchor % Math.max(timed.length, 1)]?.request;
      return {
        log: timed,
        now:
          ended === undefined
            ? span.to
            : DateTime.toEpochMillis(ended.startedAt) +
              ended.durationMs +
              since,
      };
    }),
  );

/** Tools' names: every protocol's asking tools, near misses of them, and others. */
const toolNames = pick([
  "AskUserQuestion",
  "AskUserQuestion",
  "AskUserQuestion",
  "ExitPlanMode",
  "ExitPlanMode",
  "mcp__t3-code__request_secret",
  "mcp__t3-code__request_secret",
  "request_user_input",
  "request_user_input",
  "request_user_input",
  "askuserquestion",
  "AskUserQuestions",
  "request_user_inputs",
  "mcp__t3-code__request_secrets",
  "Read",
  "exec_command",
  "",
]);

const block = Arbitrary.all({
  kind: pick(["text", "tool_use", "tool_use", "tool_use", "mcp_tool_use"]),
  name: toolNames,
}).pipe(
  Arbitrary.map(
    ({ kind, name }): Schema.Json =>
      kind === "text"
        ? { type: "text", text: name }
        : { type: kind, id: "toolu_1", name, input: {} },
  ),
);

const storedOf = (type: string, content: string): StoredContent => ({
  digest: digestOf("f"),
  type,
  role: type === "" ? "assistant" : "",
  content,
});

/**
 * A last output item: in its own protocol's shapes most often, else in
 * another's (an Anthropic message for Codex, a Codex item for the rest), a
 * message whose content is a string, content that is not JSON, or none.
 */
const lastOutput = Arbitrary.all({
  shape: pick([
    "own",
    "own",
    "own",
    "own",
    "other",
    "string",
    "garbled",
    "none",
  ]),
  blocks: Arbitrary.array(block, { maxLength: 3 }),
  type: pick([
    "function_call",
    "function_call",
    "custom_tool_call",
    "message",
    "message",
    "reasoning",
  ]),
  name: toolNames,
  phase: pick(["final_answer", "final_answer", "commentary", ""]),
}).pipe(
  Arbitrary.map(
    ({ shape, blocks, type, name, phase }) =>
      (protocol: StoredProtocol): Option.Option<StoredContent> => {
        const message = storedOf(
          "",
          JSON.stringify({ role: "assistant", content: blocks }),
        );
        const item = storedOf(
          type,
          JSON.stringify({ type, name, ...(phase === "" ? {} : { phase }) }),
        );
        const codex = protocol === "chatgpt-codex";
        switch (shape) {
          case "own":
            return Option.some(codex ? item : message);
          case "other":
            return Option.some(codex ? message : item);
          case "string":
            return Option.some(
              storedOf(
                "",
                JSON.stringify({ role: "assistant", content: name }),
              ),
            );
          case "garbled":
            return Option.some(storedOf("function_call", `{"name":"${name}"`));
          default:
            return Option.none();
        }
      },
  ),
);

/**
 * A session as activity reads it: requests of every role, protocol and
 * outcome that start a minute apart and end out of their order, each with a
 * last output item; and an instant of the clock around when one ended.
 */
export const activeSession = Arbitrary.all({
  requests: Arbitrary.array(
    Arbitrary.all({
      timing: Arbitrary.all({ minute: int(0, 5), durationMs: durations }),
      requestRole: pick<readonly [RequestRole, ...Array<RequestRole>]>([
        "main",
        "main",
        "main",
        "main",
        "subagent",
        "title",
        "utility",
      ]),
      protocol: pick([
        "anthropic-messages",
        "anthropic-messages",
        "chatgpt-codex",
        "chatgpt-codex",
        "openai-chat",
        "bifrost-responses",
        "antigravity-steps",
      ]),
      outcome: pick(["ok", "ok", "ok", "ok", "error", "cancelled", "refused"]),
      stopReason: pick([
        "end_turn",
        "end_turn",
        "tool_use",
        "tool_use",
        "completed",
        "max_tokens",
        "",
      ]),
      lastOutput,
    }),
    { maxLength: 10 },
  ),
  anchor: int(0, 9),
  since: sinceEnd,
}).pipe(
  Arbitrary.map(({ requests, anchor, since }) => {
    const read = requests.map(
      (
        { timing, requestRole, protocol, outcome, stopReason, lastOutput },
        index,
      ) => ({
        requestRole,
        request: {
          id: idOf(index, timing.minute),
          startedAt: DateTime.makeUnsafe(start + timing.minute * minute),
          protocol,
          purpose: "",
          outcome,
          durationMs: timing.durationMs,
          stopReason,
          promptSize: Option.none(),
          clientHeaders: {},
          conversation: Option.none(),
        } satisfies SessionRequest,
        lastOutput: lastOutput(protocol),
      }),
    );
    const ended = read[anchor % Math.max(read.length, 1)]?.request;
    return {
      roled: read.map(({ requestRole, request }) => ({ requestRole, request })),
      lastOutputs: new Map(
        read.map(({ request, lastOutput }) => [request.id, lastOutput]),
      ),
      now:
        ended === undefined
          ? start
          : DateTime.toEpochMillis(ended.startedAt) + ended.durationMs + since,
    };
  }),
);
