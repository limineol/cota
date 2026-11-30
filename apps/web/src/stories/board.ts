import { answer, type Fixture, never, problem, where } from "./fake-api.ts";
import { displayNames, owner } from "./fixtures.ts";
import { now } from "./overview.ts";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

const iso = (moment: number) => new Date(moment).toISOString();

type Board = Parameters<typeof answer<"tasks", "board">>[2];
type Task = Board["tasks"][number];
type Subtask = Task["subtasks"][number];
type Session = Board["sessions"][number];
type History = Parameters<typeof answer<"tasks", "history">>[2];
type Change = History["changes"][number];

const sessionId = (n: number) =>
  `0193b7d0-4a1e-7c2b-9f00-${n.toString(16).padStart(12, "0")}`;

const session = (
  n: number,
  shape: Omit<Session, "id" | "startedAt" | "endedAt"> & {
    readonly started: number;
    readonly ended: number;
  },
): Session => {
  const { started, ended, ...rest } = shape;
  return {
    ...rest,
    id: sessionId(n),
    startedAt: iso(now - started),
    endedAt: iso(now - ended),
  };
};

const item = (
  number: number,
  shape: Partial<Omit<Subtask, "number">> & Pick<Subtask, "title" | "rank">,
): Subtask => ({
  number,
  task: null,
  notes: "",
  status: "todo",
  todos: [],
  links: [],
  sessions: [],
  ...shape,
});

const todos = (of: number, ticked: ReadonlyArray<[string, boolean]>) =>
  ticked.map(([text, isTicked], index) => ({
    id: String(of * 100 + index),
    of,
    text,
    ticked: isTicked,
    rank: String.fromCharCode(105 + index),
  }));

const link = (
  of: number,
  id: number,
  url: string,
  kind: Subtask["links"][number]["kind"],
  shown: string,
) => ({ id: String(id), of, url, label: "", kind, shown });

const task = (shape: Subtask, subtasks: ReadonlyArray<Subtask> = []): Task => ({
  ...shape,
  subtasks: subtasks.map((subtask) => ({ ...subtask, task: shape.number })),
});

/** Sessions of a working week, filed under the tasks below or filed nowhere. */
export const boardSessions: ReadonlyArray<Session> = [
  session(1, {
    title: "Retry the webhook sender on connection resets",
    firstPrompt: "The sender drops events on ECONNRESET. Retry them.",
    activity: "asked",
    clients: ["claude-code"],
    machines: ["tower"],
    projects: ["acme/api"],
    started: 3 * hour,
    ended: 6 * minute,
  }),
  session(2, {
    title: null,
    firstPrompt: "Write the tests for the webhook retries",
    activity: "working",
    clients: ["codex"],
    machines: ["laptop"],
    projects: ["acme/api"],
    started: 50 * minute,
    ended: 1 * minute,
  }),
  session(3, {
    title: "Back off when the receiver answers 429",
    firstPrompt: null,
    activity: "stalled",
    clients: ["claude-code"],
    machines: ["tower"],
    projects: ["acme/api"],
    started: 5 * hour,
    ended: 2 * hour,
  }),
  session(4, {
    title: "Resize uploads in a worker",
    firstPrompt: "Move image resizing off the request path",
    activity: "asked",
    clients: ["claude-code"],
    machines: ["laptop"],
    projects: ["acme/web"],
    started: 2 * day,
    ended: 40 * minute,
  }),
  session(5, {
    title: "Pick an image library",
    firstPrompt: null,
    activity: "your-turn",
    clients: ["codex"],
    machines: ["tower"],
    projects: ["acme/web"],
    started: 5 * hour,
    ended: 3 * hour,
  }),
  session(6, {
    title: "Welcome email copy",
    firstPrompt: null,
    activity: "idle",
    clients: ["claude-code"],
    machines: ["tower"],
    projects: ["acme/mail"],
    started: 6 * day,
    ended: 5 * day,
  }),
  session(7, {
    title: "Profile the search endpoint",
    firstPrompt: null,
    activity: "idle",
    clients: ["claude-code"],
    machines: ["tower"],
    projects: ["acme/api"],
    started: 3 * day,
    ended: 2 * day,
  }),
];

/** Sessions filed nowhere that wait on the owner. */
export const unfiledSessions: ReadonlyArray<Session> = [
  session(8, {
    title: null,
    firstPrompt:
      "Why does the staging deploy keep failing on the migration step?",
    activity: "asked",
    clients: ["codex"],
    machines: ["laptop"],
    projects: ["acme/infra"],
    started: 30 * minute,
    ended: 12 * minute,
  }),
  session(9, {
    title: "Rename the billing tables",
    firstPrompt: null,
    activity: "stalled",
    clients: ["claude-code"],
    machines: ["tower"],
    projects: ["acme/api"],
    started: 9 * hour,
    ended: 7 * hour,
  }),
];

/** Six tasks in the owner's order, given in no order of their own, as the hub gives them. */
export const boardTasks: ReadonlyArray<Task> = [
  task(
    item(2, {
      title: "Send the onboarding emails",
      rank: "a",
      status: "done",
      todos: todos(2, [
        ["Write the welcome email", true],
        ["Schedule the follow-up", true],
      ]),
      sessions: [sessionId(6)],
    }),
  ),
  task(
    item(4, {
      title: "Resize images off the request path",
      rank: "d",
      status: "in-progress",
      notes: "Uploads over 5 MB time out. Decided: a worker with sharp.",
      links: [
        link(
          4,
          41,
          "https://linear.app/acme/issue/ENG-212/resize-images",
          "linear-issue",
          "ENG-212",
        ),
      ],
      todos: todos(4, [
        ["Pick a library", true],
        ["Move resizing into a worker", false],
      ]),
      sessions: [sessionId(4), sessionId(5)],
    }),
  ),
  task(
    item(12, {
      title: "Retry failed webhooks",
      rank: "b",
      status: "in-progress",
      notes:
        "The sender drops events on ECONNRESET.\nLeft: the backoff for 429s, then the pull request's review.",
      links: [
        link(
          12,
          43,
          "https://github.com/acme/api/pull/88",
          "github-pull",
          "api#88",
        ),
        link(
          12,
          44,
          "https://github.com/acme/api/issues/71",
          "github-issue",
          "api#71",
        ),
      ],
      todos: todos(12, [
        ["Retry on connection resets", true],
        ["Cap the retries", true],
        ["Test against the staging receiver", false],
      ]),
      sessions: [sessionId(1), sessionId(2)],
    }),
    [
      item(13, {
        title: "Back off on 429",
        rank: "i",
        status: "in-progress",
        todos: todos(13, [["Read Retry-After", true]]),
        sessions: [sessionId(3)],
      }),
    ],
  ),
  task(
    item(7, {
      title: "Move the billing page to the new grid",
      rank: "e",
    }),
  ),
  task(
    item(15, {
      title: "Find why search is slow",
      rank: "c",
      status: "in-progress",
      todos: todos(15, [["Profile the endpoint", true]]),
      sessions: [sessionId(7)],
    }),
    [
      item(16, { title: "Add the missing index", rank: "i", status: "done" }),
      item(17, { title: "Cache the facets", rank: "r", status: "dropped" }),
    ],
  ),
  task(
    item(9, {
      title: "Drop the legacy export",
      rank: "f",
      status: "dropped",
    }),
  ),
];

const board = (body: Board) => answer("tasks", "board", body);

type Stamp = Pick<Change, "id" | "at" | "by" | "machine" | "session">;

const stamp = (
  id: number,
  ago: number,
  given: Partial<Pick<Stamp, "by" | "machine" | "session">> = {},
): Stamp => ({
  by: { kind: "hub-key", name: "agents" },
  machine: "tower",
  session: sessionId(1),
  ...given,
  id,
  at: iso(now - ago),
});

/** Task 12's history: made by an agent, filed, worked on, and renamed by the owner. */
export const historyOf12: ReadonlyArray<Change> = [
  {
    ...stamp(9, 5 * minute),
    what: "todo",
    of: 12,
    todo: "1201",
    before: { text: "Cap the retries", ticked: false, rank: "j" },
    after: { text: "Cap the retries", ticked: true, rank: "j" },
  },
  {
    ...stamp(8, 20 * minute, { session: sessionId(3) }),
    what: "filing",
    of: 13,
    filing: sessionId(3),
    before: null,
    after: 13,
  },
  {
    ...stamp(7, 2 * hour, {
      by: { kind: "owner" },
      machine: null,
      session: null,
    }),
    what: "title",
    of: 12,
    before: "Webhook retries",
    after: "Retry failed webhooks",
  },
  {
    ...stamp(6, 2 * hour + 5 * minute),
    what: "link",
    of: 12,
    link: "43",
    before: null,
    after: { url: "https://github.com/acme/api/pull/88", label: "" },
  },
  {
    ...stamp(5, 3 * hour),
    what: "status",
    of: 12,
    before: "todo",
    after: "in-progress",
  },
  {
    ...stamp(4, 3 * hour + minute),
    what: "task",
    of: 13,
    before: null,
    after: {
      task: 12,
      title: "Back off on 429",
      notes: "",
      status: "todo",
      rank: "i",
    },
  },
  {
    ...stamp(1, 3 * hour + 2 * minute),
    what: "task",
    of: 12,
    before: null,
    after: {
      task: null,
      title: "Webhook retries",
      notes: "",
      status: "todo",
      rank: "b",
    },
  },
];

const history = (changes: ReadonlyArray<Change>) =>
  answer("tasks", "history", { changes: [...changes] });

const shared: ReadonlyArray<Fixture> = [owner, displayNames];

/** A board of six tasks, three sessions waiting on the owner under them and two filed nowhere, and task 12's history. */
export const boardOfSix: ReadonlyArray<Fixture> = [
  ...shared,
  board({
    tasks: [...boardTasks],
    sessions: [...boardSessions],
    unfiled: [...unfiledSessions],
  }),
  where(history(historyOf12), (query) => query.get("task") === "12"),
  history([]),
];

/** A board whose sessions wait on nobody. */
export const nothingWaiting: ReadonlyArray<Fixture> = [
  ...shared,
  board({
    tasks: [...boardTasks],
    sessions: boardSessions.map((each) => ({
      ...each,
      activity:
        each.activity === "asked" || each.activity === "stalled"
          ? "idle"
          : each.activity,
    })),
    unfiled: [],
  }),
];

/** A hub that keeps no task yet. */
export const emptyBoard: ReadonlyArray<Fixture> = [
  ...shared,
  board({ tasks: [], sessions: [], unfiled: [] }),
];

/** A hub that takes the read and never answers. */
export const loadingBoard: ReadonlyArray<Fixture> = [
  ...shared,
  never("tasks", "board"),
  never("tasks", "history"),
];

/** A hub whose request log cannot be read. */
export const failedBoard: ReadonlyArray<Fixture> = [
  ...shared,
  problem("tasks", "board", {
    type: "urn:cota:request-log-unavailable",
    status: 503,
    detail: "ClickHouse did not answer within 30 seconds.",
  }),
];
