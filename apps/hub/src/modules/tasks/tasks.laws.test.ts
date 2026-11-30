import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "@effect/vitest";
import { Arbitrary, Effect, Layer, Result, Schema } from "effect";
import {
  ChangeTasks,
  type Sender,
} from "#modules/tasks/02-application/commands/change-tasks.command.ts";
import { TasksRepository } from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import { ListTasks } from "#modules/tasks/02-application/queries/list-tasks.query.ts";
import * as Change from "#modules/tasks/03-domain/change.ts";
import type { Place, TaskRequest } from "#modules/tasks/03-domain/request.ts";
import * as Task from "#modules/tasks/03-domain/task.ts";
import * as SqliteTasks from "#modules/tasks/04-infrastructure/persistence/sqlite/sqlite-tasks.repository.ts";
import * as InMemoryTasks from "#modules/tasks/05-tests/fakes/in-memory-tasks.repository.ts";
import * as TasksModule from "#modules/tasks/module.ts";
import * as HubStore from "#shared/04-infrastructure/hub-store/hub-store.ts";

const scratch = mkdtempSync(join(tmpdir(), "cota-tasks-laws-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let stores = 0;
const freshPath = () => {
  stores += 1;
  return join(scratch, `${stores}.sqlite`);
};

const numbers = [1, 2, 3, 4, 5, 6] as const;
const sessions = ["s1", "s2", "s3"] as const;

/** URLs of every kind of the tasks spec's Links, with the kind and text each must be read as. */
const urls: ReadonlyArray<readonly [string, string, string]> = [
  ["https://linear.app/acme/issue/lin-12", "linear-issue", "LIN-12"],
  ["https://LINEAR.app/acme/issue/OPS_2-7/fix-it", "linear-issue", "OPS_2-7"],
  ["https://linear.app/acme/issue/LIN12", "link", "linear.app"],
  ["https://linear.app/acme/project/lin-12", "link", "linear.app"],
  ["https://github.com/acme/cota/pull/28", "github-pull", "cota#28"],
  ["https://github.com/acme/cota/pull/28/files", "github-pull", "cota#28"],
  ["https://github.com/acme/cota/issues/7/", "github-issue", "cota#7"],
  ["https://github.com/acme/cota/pull/x", "link", "github.com"],
  ["https://www.github.com/acme/cota/pull/1", "link", "www.github.com"],
  ["https://www.notion.so/Plan-1a2b", "notion-page", "Notion page"],
  ["https://acme.notion.site/Plan", "notion-page", "Notion page"],
  ["https://notion.so.example.com/Plan", "link", "notion.so.example.com"],
  ["http://example.com/a?b=c", "link", "example.com"],
  ["https://example.com/b\udc00c", "link", "example.com"],
];

const Numbered = Schema.Literals(numbers);
const Session = Schema.Literals(sessions);
/** Names the n-th todo or link of the state as it is, else one that does not exist. */
const Id = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 }));
const UrlIndex = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: urls.length - 1 }),
);
const Text = Schema.Literals(["Ship it", "  Ship it  ", "Fix \ud800", "x"]);
const Label = Schema.Literals(["", "Spec", "  "]);

const PlaceOf = <K extends Schema.Top>(sibling: K) =>
  Schema.Union([
    Schema.TaggedStruct("First", {}),
    Schema.TaggedStruct("Last", {}),
    Schema.TaggedStruct("After", { sibling }),
  ]);

/** Who sends a request: the owner, or a hub key, one of them named `owner`. */
const Author = Schema.Literals(["owner", "agents", "key named owner"]);

const Request = Schema.Union([
  Schema.TaggedStruct("Make", {
    task: Schema.NullOr(Numbered),
    title: Text,
    status: Task.Status,
    place: PlaceOf(Numbered),
  }),
  Schema.TaggedStruct("Edit", {
    number: Numbered,
    title: Schema.optional(Text),
    status: Schema.optional(Task.Status),
    place: Schema.optional(PlaceOf(Numbered)),
  }),
  Schema.TaggedStruct("Remove", { number: Numbered }),
  Schema.TaggedStruct("AddTodo", {
    of: Numbered,
    text: Text,
    ticked: Schema.Boolean,
    place: PlaceOf(Id),
  }),
  Schema.TaggedStruct("EditTodo", {
    id: Id,
    text: Schema.optional(Text),
    ticked: Schema.optional(Schema.Boolean),
    place: Schema.optional(PlaceOf(Id)),
  }),
  Schema.TaggedStruct("RemoveTodo", { id: Id }),
  Schema.TaggedStruct("AttachLink", {
    of: Numbered,
    url: UrlIndex,
    label: Label,
  }),
  Schema.TaggedStruct("EditLink", {
    id: Id,
    url: Schema.optional(UrlIndex),
    label: Schema.optional(Label),
  }),
  Schema.TaggedStruct("RemoveLink", { id: Id }),
  Schema.TaggedStruct("File", {
    session: Session,
    under: Numbered,
    move: Schema.Boolean,
  }),
  Schema.TaggedStruct("Unfile", { session: Session }),
]);

const Op = Schema.Struct({
  request: Request,
  author: Author,
  machine: Schema.NullOr(Schema.Literals(["workstation", "laptop"])),
  session: Schema.NullOr(Session),
});
type Op = typeof Op.Type;

/** Every sequence starts with two tasks, a subtask, a filed session, a todo and a link, so the rest has something to change. */
const opening: ReadonlyArray<Op> = [
  ...([null, null, 1] as const).map(
    (task): Op => ({
      request: {
        _tag: "Make",
        task,
        title: "Ship it",
        status: "todo",
        place: { _tag: "Last" },
      },
      author: "agents",
      machine: "workstation",
      session: "s1",
    }),
  ),
  {
    request: { _tag: "File", session: "s1", under: 3, move: false },
    author: "owner",
    machine: null,
    session: null,
  },
  {
    request: {
      _tag: "AddTodo",
      of: 1,
      text: "x",
      ticked: false,
      place: { _tag: "Last" },
    },
    author: "agents",
    machine: null,
    session: null,
  },
  {
    request: { _tag: "AttachLink", of: 3, url: 0, label: "" },
    author: "agents",
    machine: null,
    session: null,
  },
];

const sequences = Arbitrary.array(Arbitrary.schema(Op), {
  minLength: 20,
  maxLength: 60,
}).pipe(Arbitrary.map((ops): ReadonlyArray<Op> => [...opening, ...ops]));

const urlOf = (index: number) => urls[index]?.[0] ?? "https://example.com/";

/** The 5th names none; the others name one of the keys there are, when there are any. */
const nth = (keys: Iterable<string>, n: number) => {
  const all = [...keys].sort();
  return n === 5 ? "missing" : (all[n % all.length] ?? "missing");
};

const requestOf = ({ request }: Op, state: Change.State): TaskRequest => {
  const todo = (n: number) => nth(state.todos.keys(), n);
  const link = (n: number) => nth(state.links.keys(), n);
  const todoPlace = (place: Place<number>): Place<string> =>
    place._tag === "After"
      ? { _tag: "After", sibling: todo(place.sibling) }
      : place;
  switch (request._tag) {
    case "Make":
      return { ...request, notes: "" };
    case "AddTodo":
      return { ...request, place: todoPlace(request.place) };
    case "EditTodo":
      return {
        ...request,
        id: todo(request.id),
        place:
          request.place === undefined ? undefined : todoPlace(request.place),
      };
    case "RemoveTodo":
      return { ...request, id: todo(request.id) };
    case "AttachLink":
      return { ...request, url: urlOf(request.url) };
    case "EditLink":
      return {
        ...request,
        id: link(request.id),
        url: request.url === undefined ? undefined : urlOf(request.url),
      };
    case "RemoveLink":
      return { ...request, id: link(request.id) };
    default:
      return request;
  }
};

const senderOf = (op: Op): Sender => ({
  by:
    op.author === "owner"
      ? Task.owner
      : Task.hubKey(op.author === "agents" ? "agents" : "owner"),
  machine: op.machine,
  session: op.session,
});

interface Step {
  readonly op: Op;
  readonly outcome: Result.Result<unknown, { readonly _tag: string }>;
  readonly before: ReadonlyArray<Change.Change>;
  readonly after: ReadonlyArray<Change.Change>;
  readonly stateBefore: Change.State;
  readonly stateAfter: Change.State;
}

/** Sends each op through `ChangeTasks`, and keeps the changes and state either side of it. */
const run = (ops: ReadonlyArray<Op>) =>
  Effect.gen(function* () {
    const changeTasks = yield* ChangeTasks;
    const repository = yield* TasksRepository;
    const steps: Array<Step> = [];
    for (const op of ops) {
      const before = yield* repository.changes.pipe(Effect.orDie);
      const stateBefore = yield* repository.state.pipe(Effect.orDie);
      const outcome = yield* changeTasks
        .execute(requestOf(op, stateBefore), senderOf(op))
        .pipe(
          Effect.catchTag("HubStoreUnavailable", Effect.die),
          Effect.result,
        );
      steps.push({
        op,
        outcome,
        before,
        after: yield* repository.changes.pipe(Effect.orDie),
        stateBefore,
        stateAfter: yield* repository.state.pipe(Effect.orDie),
      });
    }
    return steps;
  });

const inMemory = Layer.mergeAll(TasksModule.overRepository).pipe(
  Layer.provideMerge(InMemoryTasks.layer),
);

const inSqlite = () =>
  TasksModule.overRepository.pipe(
    Layer.provideMerge(SqliteTasks.layer),
    Layer.provide(
      HubStore.layer({ path: freshPath(), steps: SqliteTasks.steps }),
    ),
    Layer.orDie,
  );

/** The ops run over the in-memory repository and over SQLite, each from nothing. */
const overBoth = (ops: ReadonlyArray<Op>) =>
  Effect.gen(function* () {
    return [
      yield* run(ops).pipe(Effect.provide(inMemory)),
      yield* run(ops).pipe(Effect.provide(inSqlite())),
    ] as const;
  });

const sorted = <A>(entries: Iterable<A>, key: (entry: A) => string) =>
  [...entries].sort((one, other) => (key(one) < key(other) ? -1 : 1));

/** A state as plain, ordered values, so two states compare by what they hold. */
const snapshotOf = (state: Change.State) => ({
  items: sorted(state.items.values(), ({ number }) =>
    String(number).padStart(4),
  ),
  todos: sorted(state.todos.values(), ({ id }) => id.padStart(4)),
  links: sorted(state.links.values(), ({ id }) => id.padStart(4)),
  filings: sorted(state.filings.entries(), ([session]) => session),
  lastNumber: state.lastNumber,
  lastChange: state.lastChange,
});

const last = (steps: ReadonlyArray<Step>) => {
  const step = steps.at(-1);
  if (step === undefined) throw new Error("no step ran");
  return step;
};

const runs = { arbitrary: { runs: 150 } };

describe("tasks laws", () => {
  it.effect.prop(
    "TK1: after any sequence of changes, a session is filed under at most one task or subtask, and never under one that is removed, in memory and in SQLite",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        for (const steps of yield* overBoth(ops)) {
          for (const { stateAfter } of steps) {
            for (const [session, under] of stateAfter.filings) {
              expect([session, stateAfter.items.has(under)]).toEqual([
                session,
                true,
              ]);
            }
          }
        }
      }),
    runs,
  );

  it.effect.prop(
    "TK2: after any sequence of changes, a subtask's task is a task, never a subtask, and a subtask has no subtasks, in memory and in SQLite",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        for (const steps of yield* overBoth(ops)) {
          const { stateAfter } = last(steps);
          for (const item of stateAfter.items.values()) {
            if (item.task === null) continue;
            expect([
              item.number,
              stateAfter.items.get(item.task)?.task,
            ]).toEqual([item.number, null]);
          }
        }
      }),
    runs,
  );

  it.effect("TK2: a subtask cannot be made under a subtask", () =>
    Effect.gen(function* () {
      const [memory, sqlite] = yield* overBoth([
        ...opening,
        {
          request: {
            _tag: "Make",
            task: 3,
            title: "x",
            status: "todo",
            place: { _tag: "Last" },
          },
          author: "agents",
          machine: null,
          session: null,
        },
      ]);
      for (const steps of [memory, sqlite]) {
        const step = last(steps);
        expect(
          Result.isFailure(step.outcome) && step.outcome.failure._tag,
        ).toBe("SubtaskOfSubtask");
        expect(step.after).toEqual(step.before);
      }
    }),
  );

  it.effect.prop(
    "TK3: applying every stored change in order of id to nothing gives exactly the state the hub answers, over the in-memory and the SQLite repository alike, and no change is altered or removed",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        const [memory, sqlite] = yield* overBoth(ops);
        for (const steps of [memory, sqlite]) {
          for (const { before, after, stateAfter } of steps) {
            expect(after.slice(0, before.length)).toEqual(before);
            expect(snapshotOf(Change.replayed(after))).toEqual(
              snapshotOf(stateAfter),
            );
          }
        }
        expect(last(sqlite).after).toEqual(last(memory).after);
        expect(snapshotOf(last(sqlite).stateAfter)).toEqual(
          snapshotOf(last(memory).stateAfter),
        );
      }),
    runs,
  );

  it.effect(
    "TK3: the hub store refuses to alter or remove a stored change",
    () =>
      Effect.gen(function* () {
        const path = freshPath();
        yield* run(opening).pipe(
          Effect.provide(
            TasksModule.overRepository.pipe(
              Layer.provideMerge(SqliteTasks.layer),
              Layer.provide(HubStore.layer({ path, steps: SqliteTasks.steps })),
              Layer.orDie,
            ),
          ),
        );
        const tries = yield* Effect.gen(function* () {
          const store = yield* HubStore.HubStore;
          return yield* Effect.all([
            store
              .use((database) =>
                database.run("UPDATE task_changes SET after = NULL"),
              )
              .pipe(
                Effect.flip,
                Effect.map(({ detail }) => detail),
              ),
            store
              .use((database) => database.run("DELETE FROM task_changes"))
              .pipe(
                Effect.flip,
                Effect.map(({ detail }) => detail),
              ),
          ]);
        }).pipe(
          Effect.provide(
            HubStore.layer({ path, steps: SqliteTasks.steps }).pipe(
              Layer.orDie,
            ),
          ),
        );
        expect(tries).toEqual([
          "a task change is never altered",
          "a task change is never removed",
        ]);
      }),
  );

  it.effect.prop(
    "TK4: a filing of a session filed elsewhere, without move, is refused and changes nothing, in memory and in SQLite",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        const ended = last((yield* overBoth(ops))[0]).stateAfter;
        const tries: Array<Op> = [...ended.filings].flatMap(
          ([session, under]) =>
            [...ended.items.keys()]
              .filter((number) => number !== under && number <= numbers.length)
              .map(
                (number): Op => ({
                  request: {
                    _tag: "File",
                    session: Schema.decodeUnknownSync(Session)(session),
                    under: Schema.decodeUnknownSync(Numbered)(number),
                    move: false,
                  },
                  author: "owner",
                  machine: null,
                  session: null,
                }),
              ),
        );
        for (const steps of yield* overBoth([...ops, ...tries])) {
          for (const step of steps.slice(ops.length)) {
            expect(
              Result.isFailure(step.outcome) && step.outcome.failure._tag,
            ).toBe("SessionFiledElsewhere");
            expect(step.after).toEqual(step.before);
            expect(snapshotOf(step.stateAfter)).toEqual(
              snapshotOf(step.stateBefore),
            );
          }
        }
      }),
    runs,
  );

  it.effect(
    "TK4: a session filed under one task is refused under another without move, and moved with it",
    () =>
      Effect.gen(function* () {
        const file = (move: boolean): Op => ({
          request: { _tag: "File", session: "s1", under: 2, move },
          author: "agents",
          machine: null,
          session: null,
        });
        for (const steps of yield* overBoth([
          ...opening,
          file(false),
          file(true),
        ])) {
          const [refused, moved] = steps.slice(-2);
          expect(
            refused !== undefined &&
              Result.isFailure(refused.outcome) &&
              refused.outcome.failure,
          ).toEqual(
            new Task.SessionFiledElsewhere({ session: "s1", under: 3 }),
          );
          expect(refused?.after).toEqual(refused?.before);
          expect(
            moved?.after.slice(-1).map(({ what, of, before, after }) => ({
              what,
              of,
              before,
              after,
            })),
          ).toEqual([{ what: "filing", of: 2, before: 3, after: 2 }]);
        }
      }),
  );

  it.effect.prop(
    "TK5: two links with the same URL have the same kind, whatever their labels and wherever they are attached, in memory and in SQLite",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        for (const layer of [inMemory, inSqlite()]) {
          const tasks = yield* Effect.gen(function* () {
            yield* run(ops);
            const changeTasks = yield* ChangeTasks;
            const { state } = yield* changeTasks
              .execute(
                {
                  _tag: "Make",
                  task: null,
                  title: "Links",
                  notes: "",
                  status: "todo",
                  place: { _tag: "First" },
                },
                { by: Task.owner, machine: null, session: null },
              )
              .pipe(Effect.orDie);
            const attached = [
              state.lastNumber,
              ...[...state.items.keys()].filter(
                (number) => number !== state.lastNumber,
              ),
            ].slice(0, 3);
            for (const [url] of urls) {
              for (const [at, of] of attached.entries()) {
                yield* changeTasks
                  .execute(
                    {
                      _tag: "AttachLink",
                      of,
                      url,
                      label: ["", "Spec", "  "][at] ?? "",
                    },
                    { by: Task.owner, machine: null, session: null },
                  )
                  .pipe(Effect.orDie);
              }
            }
            return yield* (yield* ListTasks).execute.pipe(Effect.orDie);
          }).pipe(Effect.provide(layer));
          const links = tasks.flatMap((task) => [
            ...task.links,
            ...task.subtasks.flatMap(({ links }) => links),
          ]);
          expect(links.length).toBeGreaterThan(0);
          for (const link of links) {
            const known = urls.find(([url]) => url.toWellFormed() === link.url);
            expect([link.url, link.kind, link.shown]).toEqual([
              link.url,
              known?.[1],
              link.label === "" ? known?.[2] : link.label,
            ]);
          }
        }
      }),
    { arbitrary: { runs: 30 } },
  );

  it.effect.prop(
    "TK6: every stored change names the owner or a hub key, and is the result of one call; a hub key never removes a task or subtask, in memory and in SQLite",
    { ops: sequences },
    ({ ops }) =>
      Effect.gen(function* () {
        for (const steps of yield* overBoth(ops)) {
          for (const step of steps) {
            const made = step.after.slice(step.before.length);
            const sender = senderOf(step.op);
            expect(
              made.map(({ by, machine, session }) => ({
                by,
                machine,
                session,
              })),
            ).toEqual(
              made.map(() => ({
                by: sender.by,
                machine: sender.machine,
                session: sender.session,
              })),
            );
            if (Result.isFailure(step.outcome)) expect(made).toEqual([]);
            if (
              step.op.request._tag === "Remove" &&
              step.op.author !== "owner"
            ) {
              expect([
                Result.isFailure(step.outcome) && step.outcome.failure._tag,
                made,
              ]).toEqual(["OwnersAlone", []]);
            }
            for (const change of made) {
              if (change.what === "task" && change.after === null) {
                expect(change.by).toEqual(Task.owner);
              }
            }
          }
        }
      }),
    runs,
  );

  it.effect(
    "TK6: removing a task removes its subtasks, their todos, links and filings, as changes of each by the owner",
    () =>
      Effect.gen(function* () {
        const op = (request: Op["request"]): Op => ({
          request,
          author: "owner",
          machine: null,
          session: null,
        });
        for (const steps of yield* overBoth([
          ...opening,
          op({
            _tag: "AddTodo",
            of: 3,
            text: "x",
            ticked: false,
            place: { _tag: "Last" },
          }),
          op({ _tag: "AttachLink", of: 1, url: 4, label: "" }),
          op({ _tag: "Remove", number: 1 }),
        ])) {
          const { before, after, stateAfter } = last(steps);
          expect(
            after
              .slice(before.length)
              .map(({ of, what, by }) => [of, what, by._tag]),
          ).toEqual([
            [3, "todo", "Owner"],
            [3, "link", "Owner"],
            [3, "filing", "Owner"],
            [3, "task", "Owner"],
            [1, "todo", "Owner"],
            [1, "link", "Owner"],
            [1, "task", "Owner"],
          ]);
          expect(snapshotOf(stateAfter)).toEqual({
            items: [
              {
                number: 2,
                task: null,
                title: "Ship it",
                notes: "",
                status: "todo",
                rank: "r",
              },
            ],
            todos: [],
            links: [],
            filings: [],
            lastNumber: 3,
            lastChange: 15,
          });
        }
      }),
  );
});
