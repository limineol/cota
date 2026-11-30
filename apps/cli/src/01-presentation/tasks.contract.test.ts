import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as Harness from "@cota/hub/harness";
import { expect, layer } from "@effect/vitest";
import { Effect } from "effect";
import {
  cota,
  joined,
  type Machine,
  onAMachine,
  readerKey,
  subscriptionKey,
} from "#05-tests/machine.ts";

/** A machine joined to the hub with its subscription key, keeping the reader key. */
const keepingTasks = (on: Machine) =>
  Effect.gen(function* () {
    const hub = yield* joined(on, [subscriptionKey]);
    const kept = yield* cota(on, ["memory", "key"], { input: [readerKey] });
    expect(kept.status).toBe(0);
    const machine = readFileSync(
      join(on.configuration, "config.toml"),
      "utf8",
    ).match(/^machine = "(.*)"$/m)?.[1];
    expect(machine).toBeDefined();
    return { hub, machine };
  });

const outside = {
  CLAUDE_CODE_SESSION_ID: undefined,
  CODEX_SESSION_ID: undefined,
};

layer(Harness.layer())("cota tasks against a whole hub", (it) => {
  it.effect(
    "makes, changes and files as the reader key, each change named by the machine and the session the client gives, and reads the history back",
    () =>
      onAMachine((on) =>
        Effect.gen(function* () {
          const { machine } = yield* keepingTasks(on);
          const inClaude = {
            ...outside,
            CLAUDE_CODE_SESSION_ID: "claude-session-1",
          };

          const made = yield* cota(
            on,
            ["tasks", "send", "POST", "/api/tasks"],
            {
              input: ['{ "title": "Retry the webhooks" }'],
              variables: outside,
            },
          );
          expect(made).toMatchObject({ status: 0, err: "" });
          const task: { readonly number: number } = JSON.parse(made.out);
          expect(JSON.parse(made.out)).toMatchObject({
            title: "Retry the webhooks",
            status: "todo",
            task: null,
          });

          const started = yield* cota(
            on,
            ["tasks", "send", "patch", `/api/tasks/${task.number}`],
            { input: ['{ "status": "in-progress" }'], variables: inClaude },
          );
          expect(started.status).toBe(0);
          expect(JSON.parse(started.out)).toMatchObject({
            status: "in-progress",
          });

          const session = yield* cota(on, ["tasks", "session"], {
            variables: inClaude,
          });
          expect(session).toEqual({
            status: 0,
            out: "claude-session-1\n",
            err: "",
          });
          const filed = yield* cota(
            on,
            ["tasks", "send", "PUT", "/api/filings/claude-session-1"],
            {
              input: [`{ "under": ${task.number} }`],
              variables: { ...outside, CODEX_SESSION_ID: "codex-session-1" },
            },
          );
          expect(JSON.parse(filed.out)).toEqual({
            session: "claude-session-1",
            under: task.number,
          });

          const todo = yield* cota(
            on,
            ["tasks", "send", "POST", `/api/tasks/${task.number}/todos`],
            { input: ['{ "text": "Back off" }'], variables: inClaude },
          );
          const { id }: { readonly id: string } = JSON.parse(todo.out);
          expect(
            yield* cota(on, ["tasks", "send", "DELETE", `/api/todos/${id}`], {
              variables: inClaude,
            }),
          ).toEqual({ status: 0, out: "", err: "" });

          const shown = yield* cota(on, [
            "tasks",
            "get",
            `/api/tasks/${task.number}`,
          ]);
          expect(JSON.parse(shown.out)).toMatchObject({
            status: "in-progress",
            sessions: ["claude-session-1"],
            todos: [],
          });

          const history = yield* cota(on, [
            "tasks",
            "get",
            "/api/task-changes",
            `task=${task.number}`,
            "limit=10",
          ]);
          expect(history.status).toBe(0);
          const changes: ReadonlyArray<Record<string, unknown>> = JSON.parse(
            history.out,
          ).changes;
          expect(
            changes.map(({ what, by, machine, session }) => ({
              what,
              by,
              machine,
              session,
            })),
          ).toEqual([
            {
              what: "todo",
              by: { kind: "hub-key", name: "agents" },
              machine,
              session: "claude-session-1",
            },
            {
              what: "todo",
              by: { kind: "hub-key", name: "agents" },
              machine,
              session: "claude-session-1",
            },
            {
              what: "filing",
              by: { kind: "hub-key", name: "agents" },
              machine,
              session: "codex-session-1",
            },
            {
              what: "status",
              by: { kind: "hub-key", name: "agents" },
              machine,
              session: "claude-session-1",
            },
            {
              what: "task",
              by: { kind: "hub-key", name: "agents" },
              machine,
              session: null,
            },
          ]);

          const removed = yield* cota(
            on,
            ["tasks", "send", "DELETE", `/api/tasks/${task.number}`],
            { variables: inClaude },
          );
          expect(removed.status).toBe(1);
          expect(removed.out).toBe("");
          expect(removed.err).toMatch(/^cota: the hub answered 403: /);

          const refused = yield* cota(
            on,
            ["tasks", "send", "PUT", "/api/filings/claude-session-1"],
            { input: ['{ "under": 999 }'], variables: inClaude },
          );
          expect(refused.status).toBe(1);
          expect(refused.err).toMatch(
            /^cota: the hub answered 404: .*urn:cota:no-such-task/,
          );

          for (const printed of [
            made,
            started,
            filed,
            todo,
            shown,
            history,
            removed,
            refused,
          ]) {
            expect(printed.out + printed.err).not.toContain(readerKey);
          }
        }),
      ),
  );

  it.effect(
    "says when no client gave a session, and refuses what is not a tasks' endpoint or a change before asking the hub",
    () =>
      onAMachine((on) =>
        Effect.gen(function* () {
          yield* keepingTasks(on);
          expect(
            yield* cota(on, ["tasks", "session"], { variables: outside }),
          ).toEqual({
            status: 1,
            out: "",
            err: "cota: this command was not run by a client that says its session: CLAUDE_CODE_SESSION_ID and CODEX_SESSION_ID are not set.\n",
          });
          expect(
            yield* cota(on, ["tasks", "session"], {
              variables: { ...outside, CODEX_SESSION_ID: "codex-session-2" },
            }),
          ).toMatchObject({ status: 0, out: "codex-session-2\n" });
          expect(
            yield* cota(on, ["tasks", "session"], {
              variables: {
                CLAUDE_CODE_SESSION_ID: " ",
                CODEX_SESSION_ID: "codex-session-2",
              },
            }),
          ).toMatchObject({ status: 0, out: "codex-session-2\n" });
          expect(
            yield* cota(on, ["tasks", "session"], {
              variables: {
                CLAUDE_CODE_SESSION_ID: "claude-session-2",
                CODEX_SESSION_ID: "codex-session-2",
              },
            }),
          ).toMatchObject({ status: 0, out: "claude-session-2\n" });

          for (const argv of [
            ["tasks", "get", "/api/sessions"],
            ["tasks", "get", "/api/tasks?status=done"],
            ["tasks", "send", "GET", "/api/tasks"],
            ["tasks", "send", "POST", "/api/session-titles"],
            ["tasks", "send", "POST"],
            ["tasks", "list"],
          ]) {
            const used = yield* cota(on, argv);
            expect(used.status).toBe(2);
            expect(used.out).toBe("");
            expect(used.err).toMatch(/^cota: /);
          }
        }),
      ),
  );

  it.effect("without a reader key, says so and asks nothing", () =>
    onAMachine((on) =>
      Effect.gen(function* () {
        yield* joined(on, [subscriptionKey]);
        expect(
          yield* cota(on, ["tasks", "send", "POST", "/api/tasks"], {
            input: ['{ "title": "Unasked" }'],
          }),
        ).toEqual({
          status: 1,
          out: "",
          err: "cota: this machine keeps no reader key; the owner gives it one with cota memory key.\n",
        });
      }),
    ),
  );
});
