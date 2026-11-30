import type { Database } from "bun:sqlite";
import { DateTime, Effect, Layer, Result, Schema } from "effect";
import {
  type Changed,
  TasksRepository,
} from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import {
  applied,
  type Change,
  Edit,
  type Stamp,
  type State,
  stamped,
} from "#modules/tasks/03-domain/change.ts";
import type { Item, Link, Todo } from "#modules/tasks/03-domain/task.ts";
import { Status } from "#modules/tasks/03-domain/task.ts";
import {
  HubStore,
  type Step,
} from "#shared/04-infrastructure/hub-store/hub-store.ts";

export const steps: ReadonlyArray<Step> = [
  {
    name: "tasks/0001-tasks",
    sql: `CREATE TABLE tasks (
  number INTEGER PRIMARY KEY,
  task INTEGER REFERENCES tasks (number),
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL,
  rank TEXT NOT NULL
);
CREATE TABLE task_todos (
  id TEXT PRIMARY KEY,
  of INTEGER NOT NULL REFERENCES tasks (number),
  text TEXT NOT NULL,
  ticked INTEGER NOT NULL,
  rank TEXT NOT NULL
);
CREATE TABLE task_links (
  id TEXT PRIMARY KEY,
  of INTEGER NOT NULL REFERENCES tasks (number),
  url TEXT NOT NULL,
  label TEXT NOT NULL
);
CREATE TABLE task_filings (
  session TEXT PRIMARY KEY,
  under INTEGER NOT NULL REFERENCES tasks (number)
);
CREATE TABLE task_changes (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  hub_key TEXT,
  machine TEXT,
  session TEXT,
  of INTEGER NOT NULL,
  what TEXT NOT NULL,
  key TEXT,
  before TEXT,
  after TEXT
);
CREATE TRIGGER task_changes_never_altered BEFORE UPDATE ON task_changes
BEGIN SELECT RAISE(ABORT, 'a task change is never altered'); END;
CREATE TRIGGER task_changes_never_removed BEFORE DELETE ON task_changes
BEGIN SELECT RAISE(ABORT, 'a task change is never removed'); END`,
  },
];

const decodeItem = Schema.decodeUnknownSync(
  Schema.Struct({
    number: Schema.Int,
    task: Schema.NullOr(Schema.Int),
    title: Schema.String,
    notes: Schema.String,
    status: Status,
    rank: Schema.String,
  }),
);

const decodeTodo = Schema.decodeUnknownSync(
  Schema.Struct({
    id: Schema.String,
    of: Schema.Int,
    text: Schema.String,
    ticked: Schema.Int,
    rank: Schema.String,
  }),
);

const decodeLink = Schema.decodeUnknownSync(
  Schema.Struct({
    id: Schema.String,
    of: Schema.Int,
    url: Schema.String,
    label: Schema.String,
  }),
);

const decodeFiling = Schema.decodeUnknownSync(
  Schema.Struct({ session: Schema.String, under: Schema.Int }),
);

const ChangeRow = Schema.Struct({
  id: Schema.Int,
  at: Schema.DateTimeUtcFromString,
  hub_key: Schema.NullOr(Schema.String),
  machine: Schema.NullOr(Schema.String),
  session: Schema.NullOr(Schema.String),
  of: Schema.Int,
  what: Schema.String,
  key: Schema.NullOr(Schema.String),
  before: Schema.NullOr(Schema.String),
  after: Schema.NullOr(Schema.String),
});

const decodeChangeRow = Schema.decodeUnknownSync(ChangeRow);
const decodeEdit = Schema.decodeUnknownSync(Edit);

const keyFields = { todo: "todo", link: "link", filing: "filing" } as const;

const keyOf = (edit: Edit): string | null =>
  edit.what === "todo"
    ? edit.todo
    : edit.what === "link"
      ? edit.link
      : edit.what === "filing"
        ? edit.filing
        : null;

const jsonOf = (value: unknown): string | null =>
  value === null ? null : JSON.stringify(value);

const parsed = (text: string | null): unknown =>
  text === null ? null : JSON.parse(text);

const changeOf = (row: unknown): Change => {
  const change = decodeChangeRow(row);
  const keyField =
    change.what in keyFields
      ? keyFields[change.what as keyof typeof keyFields]
      : undefined;
  const edit = decodeEdit({
    what: change.what,
    of: change.of,
    before: parsed(change.before),
    after: parsed(change.after),
    ...(keyField === undefined ? {} : { [keyField]: change.key }),
  });
  return {
    ...edit,
    id: change.id,
    at: change.at,
    by:
      change.hub_key === null
        ? { _tag: "Owner" }
        : { _tag: "HubKey", name: change.hub_key },
    machine: change.machine,
    session: change.session,
  };
};

const stateOf = (database: Database): State => {
  const items = database
    .query("SELECT number, task, title, notes, status, rank FROM tasks")
    .all()
    .map((row): Item => decodeItem(row));
  const todos = database
    .query("SELECT id, of, text, ticked, rank FROM task_todos")
    .all()
    .map((row): Todo => {
      const todo = decodeTodo(row);
      return { ...todo, ticked: todo.ticked === 1 };
    });
  const links = database
    .query("SELECT id, of, url, label FROM task_links")
    .all()
    .map((row): Link => decodeLink(row));
  const filings = database
    .query("SELECT session, under FROM task_filings")
    .all()
    .map((row) => decodeFiling(row));
  const [lastNumber, lastChange] = database
    .query(
      "SELECT coalesce(max(of), 0) AS lastNumber, coalesce(max(id), 0) AS lastChange FROM task_changes",
    )
    .values()[0] ?? [0, 0];
  return {
    items: new Map(items.map((item) => [item.number, item])),
    todos: new Map(todos.map((todo) => [todo.id, todo])),
    links: new Map(links.map((link) => [link.id, link])),
    filings: new Map(filings.map(({ session, under }) => [session, under])),
    lastNumber: Number(lastNumber),
    lastChange: Number(lastChange),
  };
};

const fieldUpdates = {
  title: "UPDATE tasks SET title = ? WHERE number = ?",
  notes: "UPDATE tasks SET notes = ? WHERE number = ?",
  rank: "UPDATE tasks SET rank = ? WHERE number = ?",
  status: "UPDATE tasks SET status = ? WHERE number = ?",
} as const;

/** Makes the tables the state the change leads to. */
const applyToTables = (database: Database, change: Change) => {
  switch (change.what) {
    case "task":
      if (change.after === null) {
        database.query("DELETE FROM tasks WHERE number = ?").run(change.of);
      } else {
        const { task, title, notes, status, rank } = change.after;
        database
          .query(
            "INSERT INTO tasks (number, task, title, notes, status, rank) VALUES (?, ?, ?, ?, ?, ?)",
          )
          .run(change.of, task, title, notes, status, rank);
      }
      return;
    case "title":
    case "notes":
    case "rank":
    case "status":
      database.query(fieldUpdates[change.what]).run(change.after, change.of);
      return;
    case "todo":
      if (change.after === null) {
        database.query("DELETE FROM task_todos WHERE id = ?").run(change.todo);
      } else {
        const { text, ticked, rank } = change.after;
        database
          .query(
            `INSERT INTO task_todos (id, of, text, ticked, rank) VALUES (?, ?, ?, ?, ?)
ON CONFLICT (id) DO UPDATE SET text = excluded.text, ticked = excluded.ticked, rank = excluded.rank`,
          )
          .run(change.todo, change.of, text, ticked ? 1 : 0, rank);
      }
      return;
    case "link":
      if (change.after === null) {
        database.query("DELETE FROM task_links WHERE id = ?").run(change.link);
      } else {
        const { url, label } = change.after;
        database
          .query(
            `INSERT INTO task_links (id, of, url, label) VALUES (?, ?, ?, ?)
ON CONFLICT (id) DO UPDATE SET url = excluded.url, label = excluded.label`,
          )
          .run(change.link, change.of, url, label);
      }
      return;
    case "filing":
      if (change.after === null) {
        database
          .query("DELETE FROM task_filings WHERE session = ?")
          .run(change.filing);
      } else {
        database
          .query(
            `INSERT INTO task_filings (session, under) VALUES (?, ?)
ON CONFLICT (session) DO UPDATE SET under = excluded.under`,
          )
          .run(change.filing, change.after);
      }
      return;
  }
};

const insertChange = (database: Database, change: Change) =>
  database
    .query(
      "INSERT INTO task_changes (id, at, hub_key, machine, session, of, what, key, before, after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      change.id,
      DateTime.formatIso(change.at),
      change.by._tag === "HubKey" ? change.by.name : null,
      change.machine,
      change.session,
      change.of,
      change.what,
      keyOf(change),
      jsonOf(change.before),
      jsonOf(change.after),
    );

/** Tasks and their changes in the hub store's `tasks`, `task_todos`, `task_links`, `task_filings` and `task_changes` tables (`docs/specs/hub-store/spec.md`). */
export const layer: Layer.Layer<TasksRepository, never, HubStore> =
  Layer.effect(
    TasksRepository,
    Effect.gen(function* () {
      const store = yield* HubStore;
      return TasksRepository.of({
        state: store.use(stateOf),
        changes: store.use((database) =>
          database
            .query(
              "SELECT id, at, hub_key, machine, session, of, what, key, before, after FROM task_changes ORDER BY id",
            )
            .all()
            .map(changeOf),
        ),
        change: <E>(
          decide: (state: State) => Result.Result<ReadonlyArray<Edit>, E>,
          stamp: Stamp,
        ) =>
          store
            .use((database) =>
              database.transaction((): Result.Result<Changed, E> => {
                const before = stateOf(database);
                const decided = decide(before);
                if (Result.isFailure(decided)) {
                  return Result.fail(decided.failure);
                }
                const made = stamped(before, decided.success, stamp);
                for (const change of made) {
                  insertChange(database, change);
                  applyToTables(database, change);
                }
                return Result.succeed({
                  changes: made,
                  state: applied(before, made),
                });
              })(),
            )
            .pipe(Effect.flatMap((result) => Effect.fromResult(result))),
      });
    }),
  );
