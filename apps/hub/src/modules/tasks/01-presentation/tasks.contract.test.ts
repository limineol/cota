import { expect, layer } from "@effect/vitest";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import * as FakeProvider from "#shared/05-tests/fake-provider.ts";
import * as Harness from "#shared/05-tests/harness.ts";

const fleet = { "x-cota-key": Harness.secrets.fleetHubKey };

const reader = {
  "x-cota-key": Harness.secrets.readerHubKey,
  "x-cota-machine": "workstation",
  "x-cota-session": "session-a",
};

interface Answer {
  readonly status: number;
  readonly body: unknown;
}

const call = (
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: unknown,
) =>
  Effect.gen(function* () {
    const answer = yield* Harness.send(`/api${path}`, {
      method,
      headers:
        body === undefined
          ? headers
          : { ...headers, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = yield* Harness.textOf(answer);
    return {
      status: answer.status,
      body: text === "" ? null : JSON.parse(text),
    } satisfies Answer;
  });

const owner = Effect.map(Harness.signIn(), ({ cookie }) => ({ cookie }));

const typeOf = ({ body }: Answer) =>
  typeof body === "object" && body !== null && "type" in body
    ? body.type
    : undefined;

const numberOf = ({ body }: Answer): number =>
  typeof body === "object" &&
  body !== null &&
  "number" in body &&
  typeof body.number === "number"
    ? body.number
    : 0;

const changesOf = (query: string) =>
  Effect.map(
    call("GET", `/task-changes${query}`, reader),
    ({ body }) =>
      (body as { readonly changes: ReadonlyArray<Record<string, unknown>> })
        .changes,
  );

/** A change without its time, which the test clock leaves at the epoch. */
const withoutAt = ({ at: _, ...change }: Record<string, unknown>) => change;

layer(Harness.layer())("the tasks group: making tasks", (it) => {
  it.effect(
    "makes a task and a subtask with a reader key, each change named by its key, the machine it came from and the session it says",
    () =>
      Effect.gen(function* () {
        const task = yield* call("POST", "/tasks", reader, {
          title: "  Ship the board  ",
          notes: "Waiting on you first.",
        });
        expect(task).toEqual({
          status: 200,
          body: {
            number: 1,
            task: null,
            title: "Ship the board",
            notes: "Waiting on you first.",
            status: "todo",
            rank: "i",
            todos: [],
            links: [],
            sessions: [],
            subtasks: [],
          },
        });
        const subtask = yield* call(
          "POST",
          "/tasks",
          { "x-cota-key": Harness.secrets.readerHubKey },
          { title: "The history", task: 1, status: "in-progress" },
        );
        expect(subtask.status).toBe(200);
        expect((yield* call("GET", "/tasks", reader)).body).toEqual({
          tasks: [
            {
              number: 1,
              task: null,
              title: "Ship the board",
              notes: "Waiting on you first.",
              status: "todo",
              rank: "i",
              todos: [],
              links: [],
              sessions: [],
              subtasks: [
                {
                  number: 2,
                  task: 1,
                  title: "The history",
                  notes: "",
                  status: "in-progress",
                  rank: "i",
                  todos: [],
                  links: [],
                  sessions: [],
                },
              ],
            },
          ],
        });
        expect((yield* changesOf("?task=1")).map(withoutAt)).toEqual([
          {
            id: 2,
            by: { kind: "hub-key", name: "agents" },
            machine: null,
            session: null,
            of: 2,
            what: "task",
            before: null,
            after: {
              task: 1,
              title: "The history",
              notes: "",
              status: "in-progress",
              rank: "i",
            },
          },
          {
            id: 1,
            by: { kind: "hub-key", name: "agents" },
            machine: "workstation",
            session: "session-a",
            of: 1,
            what: "task",
            before: null,
            after: {
              task: null,
              title: "Ship the board",
              notes: "Waiting on you first.",
              status: "todo",
              rank: "i",
            },
          },
        ]);
      }),
  );

  it.effect(
    "refuses a subtask of a subtask, a place after one of another list, and what does not exist",
    () =>
      Effect.gen(function* () {
        const parent = numberOf(
          yield* call("POST", "/tasks", reader, { title: "Parent" }),
        );
        const subtask = numberOf(
          yield* call("POST", "/tasks", reader, {
            title: "Child",
            task: parent,
          }),
        );
        const before = yield* changesOf("");
        const answers = [
          yield* call("POST", "/tasks", reader, { title: "x", task: subtask }),
          yield* call("POST", "/tasks", reader, { title: "x", after: subtask }),
          yield* call("POST", "/tasks", reader, { title: "x", task: 99 }),
          yield* call("PATCH", "/tasks/99", reader, { title: "x" }),
          yield* call("GET", "/tasks/99", reader),
          yield* call("POST", "/tasks/99/todos", reader, { text: "x" }),
          yield* call("PATCH", "/todos/99", reader, { ticked: true }),
          yield* call("DELETE", "/task-links/99", reader),
          yield* call("DELETE", "/filings/session-z", reader),
          yield* call("PUT", "/filings/session-z", reader, { under: 99 }),
          yield* call("GET", "/task-changes?task=99", reader),
          yield* call("POST", "/tasks", reader, { title: "   " }),
          yield* call("POST", `/tasks/${parent}/links`, reader, {
            url: "ftp://x.y/",
          }),
        ];
        expect(
          answers.map((answer) => [answer.status, typeOf(answer)]),
        ).toEqual([
          [400, "urn:cota:subtask-of-subtask"],
          [400, "urn:cota:not-a-sibling"],
          [404, "urn:cota:no-such-task"],
          [404, "urn:cota:no-such-task"],
          [404, "urn:cota:no-such-task"],
          [404, "urn:cota:no-such-task"],
          [404, "urn:cota:no-such-todo"],
          [404, "urn:cota:no-such-task-link"],
          [404, "urn:cota:no-such-filing"],
          [404, "urn:cota:no-such-task"],
          [404, "urn:cota:no-such-task"],
          [400, "about:blank"],
          [400, "about:blank"],
        ]);
        expect(yield* changesOf("")).toEqual(before);
      }),
  );
});

layer(Harness.layer())("the tasks group: todos and links", (it) => {
  it.effect(
    "adds, ticks and reorders todos, and reads each link's kind from its URL",
    () =>
      Effect.gen(function* () {
        const task = numberOf(
          yield* call("POST", "/tasks", reader, { title: "Ship the board" }),
        );
        const first = yield* call("POST", `/tasks/${task}/todos`, reader, {
          text: "Write the spec",
        });
        const second = yield* call("POST", `/tasks/${task}/todos`, reader, {
          text: "Build it",
        });
        expect([first, second]).toEqual([
          {
            status: 200,
            body: {
              id: "2",
              of: 1,
              text: "Write the spec",
              ticked: false,
              rank: "i",
            },
          },
          {
            status: 200,
            body: {
              id: "3",
              of: 1,
              text: "Build it",
              ticked: false,
              rank: "r",
            },
          },
        ]);
        expect(
          yield* call("PATCH", "/todos/3", reader, {
            ticked: true,
            after: null,
          }),
        ).toEqual({
          status: 200,
          body: { id: "3", of: 1, text: "Build it", ticked: true, rank: "9" },
        });
        const links = [
          yield* call("POST", `/tasks/${task}/links`, reader, {
            url: "https://linear.app/acme/issue/lin-12/ship-the-board",
          }),
          yield* call("POST", `/tasks/${task}/links`, reader, {
            url: "https://github.com/acme/cota/pull/29",
            label: "  The tasks module ",
          }),
        ];
        expect(links.map(({ body }) => body)).toEqual([
          {
            id: "5",
            of: 1,
            url: "https://linear.app/acme/issue/lin-12/ship-the-board",
            label: "",
            kind: "linear-issue",
            shown: "LIN-12",
          },
          {
            id: "6",
            of: 1,
            url: "https://github.com/acme/cota/pull/29",
            label: "The tasks module",
            kind: "github-pull",
            shown: "The tasks module",
          },
        ]);
        expect(
          (yield* call("PATCH", "/task-links/6", reader, { label: "" })).body,
        ).toEqual({
          id: "6",
          of: 1,
          url: "https://github.com/acme/cota/pull/29",
          label: "",
          kind: "github-pull",
          shown: "cota#29",
        });
        expect((yield* call("DELETE", "/todos/2", reader)).status).toBe(204);
        const read = (yield* call("GET", `/tasks/${task}`, reader)).body as {
          readonly todos: ReadonlyArray<{ readonly id: string }>;
          readonly links: ReadonlyArray<{ readonly id: string }>;
        };
        expect([
          read.todos.map(({ id }) => id),
          read.links.map(({ id }) => id),
        ]).toEqual([["3"], ["5", "6"]]);
      }),
  );
});

layer(Harness.layer())("the tasks group: filing", (it) => {
  it.effect(
    "TK4: filing a session filed under another task, without move, is refused 409 and changes nothing; with move, it moves",
    () =>
      Effect.gen(function* () {
        yield* call("POST", "/tasks", reader, { title: "One" });
        yield* call("POST", "/tasks", reader, { title: "Two" });
        expect(
          yield* call("PUT", "/filings/session-x", reader, { under: 1 }),
        ).toEqual({ status: 200, body: { session: "session-x", under: 1 } });
        const tasks = yield* call("GET", "/tasks", reader);
        const changes = yield* changesOf("");
        const refused = yield* call("PUT", "/filings/session-x", reader, {
          under: 2,
        });
        expect([refused.status, typeOf(refused)]).toEqual([
          409,
          "urn:cota:session-filed-elsewhere",
        ]);
        expect([
          yield* call("GET", "/tasks", reader),
          yield* changesOf(""),
        ]).toEqual([tasks, changes]);
        expect(
          (yield* call("PUT", "/filings/session-x", reader, {
            under: 2,
            move: true,
          })).status,
        ).toBe(200);
        const moved = {
          id: 4,
          by: { kind: "hub-key", name: "agents" },
          machine: "workstation",
          session: "session-a",
          of: 2,
          what: "filing",
          filing: "session-x",
          before: 1,
          after: 2,
        };
        expect([
          (yield* changesOf("?task=1")).map(withoutAt)[0],
          (yield* changesOf("?task=2")).map(withoutAt)[0],
        ]).toEqual([moved, moved]);
        expect(
          (yield* call("DELETE", "/filings/session-x", reader)).status,
        ).toBe(204);
        expect(
          (
            (yield* call("GET", "/tasks/2", reader)).body as {
              readonly sessions: ReadonlyArray<string>;
            }
          ).sessions,
        ).toEqual([]);
      }),
  );
});

/** Five changes by the reader key: a task, its subtask, a todo, a link and a filing. */
const madeByReader = Effect.gen(function* () {
  yield* call("POST", "/tasks", reader, { title: "Ship the board" });
  yield* call("POST", "/tasks", reader, { title: "History", task: 1 });
  yield* call("POST", "/tasks/2/todos", reader, { text: "Read it" });
  yield* call("POST", "/tasks/1/links", reader, {
    url: "https://github.com/acme/cota/pull/29",
  });
  yield* call("PUT", "/filings/session-x", reader, { under: 2 });
});

layer(Harness.layer())("the tasks group: removing", (it) => {
  it.effect(
    "TK6: a reader key gets 403 removing a task, which stays as it was; the owner removes it with its subtasks, todos, links and filings, and its history stays",
    () =>
      Effect.gen(function* () {
        yield* madeByReader;
        const task = yield* call("GET", "/tasks/1", reader);
        const history = yield* changesOf("?task=1");
        const refused = yield* call("DELETE", "/tasks/1", reader);
        expect([refused.status, typeOf(refused)]).toEqual([
          403,
          "urn:cota:not-allowed",
        ]);
        expect([
          yield* call("GET", "/tasks/1", reader),
          yield* changesOf("?task=1"),
        ]).toEqual([task, history]);
        expect((yield* call("DELETE", "/tasks/1", yield* owner)).status).toBe(
          204,
        );
        expect(
          [
            yield* call("GET", "/tasks/1", reader),
            yield* call("GET", "/tasks/2", reader),
          ].map(typeOf),
        ).toEqual(["urn:cota:no-such-task", "urn:cota:no-such-task"]);
        expect((yield* call("GET", "/tasks", reader)).body).toEqual({
          tasks: [],
        });
        const after = yield* changesOf("?task=1");
        expect(after.slice(5)).toEqual(history);
        expect(
          after
            .slice(0, 5)
            .map(({ of, what, by }) => [
              of,
              what,
              (by as { kind: string }).kind,
            ]),
        ).toEqual([
          [1, "task", "owner"],
          [1, "link", "owner"],
          [2, "task", "owner"],
          [2, "filing", "owner"],
          [2, "todo", "owner"],
        ]);
      }),
  );
});

layer(Harness.layer())("the tasks group: history", (it) => {
  it.effect(
    "narrows the history to one author, machine or session, and pages it newest first",
    () =>
      Effect.gen(function* () {
        yield* madeByReader;
        yield* call("DELETE", "/tasks/1", yield* owner);
        const ids = (changes: ReadonlyArray<Record<string, unknown>>) =>
          changes.map(({ id }) => id);
        expect([
          ids(yield* changesOf("")),
          ids(yield* changesOf("?by=owner")),
          ids(yield* changesOf("?hub_key=agents")),
          ids(yield* changesOf("?hub_key=owner")),
          ids(yield* changesOf("?machine=workstation&session=session-a")),
          ids(yield* changesOf("?machine=laptop")),
          ids(yield* changesOf("?before=4&limit=2")),
          ids(yield* changesOf("?to=1970-01-01T00:00:00.000Z")),
        ]).toEqual([
          [10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
          [10, 9, 8, 7, 6],
          [5, 4, 3, 2, 1],
          [],
          [5, 4, 3, 2, 1],
          [],
          [3, 2],
          [],
        ]);
      }),
  );
});

/** A Claude Code main request in a session, answered with a call to the tool named, at the hub's clock. */
const claudeCode = (session: string, tool: string, stopReason = "tool_use") =>
  Effect.gen(function* () {
    const fake = yield* FakeProvider.FakeProvider;
    fake.answer({
      headers: [["content-type", "application/json"]],
      chunks: [
        JSON.stringify({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-5",
          content:
            tool === ""
              ? [{ type: "text", text: "Done." }]
              : [{ type: "tool_use", id: "toolu_1", name: tool, input: {} }],
          stop_reason: stopReason,
          usage: { input_tokens: 10, output_tokens: 7 },
        }),
      ],
    });
    yield* Harness.send("/pools/claude/v1/messages", {
      method: "POST",
      headers: {
        "x-cota-key": Harness.secrets.clientsHubKey,
        authorization: "Bearer sk-ant-oat01-a-login-for-the-board",
        "content-type": "application/json",
        "x-claude-code-session-id": session,
        "x-claude-code-request-class": "main",
        "user-agent": "claude-cli/2.1.322 (external, cli)",
      },
      body: JSON.stringify({
        model: "claude-opus-5-5",
        max_tokens: 1000,
        system: [{ type: "text", text: "You are Claude Code." }],
        tools: [
          {
            name: "Read",
            description: "Reads a file.",
            input_schema: { type: "object" },
          },
        ],
        messages: [{ role: "user", content: `Work on ${session}.` }],
      }),
    }).pipe(Effect.andThen(Harness.textOf));
  });

layer(Harness.layer())("the tasks group: the board", (it) => {
  it.effect(
    "answers the filed sessions that have traffic, and the unfiled ones of the last 25 hours that are asked or stalled, latest first, to a reader key",
    () =>
      Effect.gen(function* () {
        yield* claudeCode("filed-long-ago", "AskUserQuestion");
        yield* claudeCode("unfiled-long-ago", "AskUserQuestion");
        yield* TestClock.adjust("26 hours");
        yield* claudeCode("a-stalled", "Read");
        yield* TestClock.adjust("15 minutes");
        yield* claudeCode("asked-c", "AskUserQuestion");
        yield* claudeCode("asked-b", "AskUserQuestion");
        yield* claudeCode("filed-asked", "AskUserQuestion");
        yield* TestClock.adjust("1 minute");
        yield* claudeCode("your-turn", "", "end_turn");
        yield* claudeCode("working", "Read");
        yield* claudeCode("filed-in-subtask", "", "end_turn");
        yield* Harness.recorded(9);
        yield* call("PUT", "/session-titles", fleet, {
          titles: { "filed-asked": "Name the board" },
        });
        yield* call("POST", "/tasks", reader, { title: "Ship the board" });
        yield* call("POST", "/tasks", reader, { title: "Hub", task: 1 });
        for (const [session, under] of [
          ["filed-asked", 1],
          ["filed-long-ago", 1],
          ["never-recorded", 1],
          ["filed-in-subtask", 2],
        ] as const) {
          yield* call("PUT", `/filings/${session}`, reader, { under });
        }

        const client = yield* Harness.api(reader);
        const board = yield* client.tasks.board();
        const { session: listed } = yield* client.sessions.session({
          params: { session: "filed-asked" },
        });

        expect(
          board.tasks.map(({ number, sessions }) => [number, sessions]),
        ).toEqual([[1, ["filed-asked", "filed-long-ago", "never-recorded"]]]);
        expect(
          board.sessions.map(({ id, title, firstPrompt, activity }) => ({
            id,
            title,
            firstPrompt,
            activity,
          })),
        ).toEqual([
          {
            id: "filed-asked",
            title: "Name the board",
            firstPrompt: "Work on filed-asked.",
            activity: "asked",
          },
          {
            id: "filed-in-subtask",
            title: null,
            firstPrompt: "Work on filed-in-subtask.",
            activity: "your-turn",
          },
          {
            id: "filed-long-ago",
            title: null,
            firstPrompt: "Work on filed-long-ago.",
            activity: "idle",
          },
        ]);
        expect(board.sessions[0]).toEqual({
          id: listed.id,
          title: listed.title?.text,
          firstPrompt: listed.firstPrompt,
          activity: listed.activity,
          clients: listed.clients,
          machines: listed.machines,
          projects: listed.projects,
          startedAt: listed.startedAt,
          endedAt: listed.endedAt,
        });
        expect(board.unfiled.map(({ id, activity }) => [id, activity])).toEqual(
          [
            ["asked-b", "asked"],
            ["asked-c", "asked"],
            ["a-stalled", "stalled"],
          ],
        );
      }),
  );
});
