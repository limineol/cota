import { Effect, Option } from "effect";
import type { HttpApiBuilder } from "effect/http-api";
import type { ListedSession } from "#modules/request-log/02-application/queries/list-sessions.query.ts";
import {
  ChangeTasks,
  type Sender,
} from "#modules/tasks/02-application/commands/change-tasks.command.ts";
import type { Changed } from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import { ListTasks } from "#modules/tasks/02-application/queries/list-tasks.query.ts";
import { ReadBoard } from "#modules/tasks/02-application/queries/read-board.query.ts";
import { ReadHistory } from "#modules/tasks/02-application/queries/read-history.query.ts";
import { ReadTask } from "#modules/tasks/02-application/queries/read-task.query.ts";
import type { Change } from "#modules/tasks/03-domain/change.ts";
import * as History from "#modules/tasks/03-domain/history.ts";
import * as Listing from "#modules/tasks/03-domain/listing.ts";
import type { Place } from "#modules/tasks/03-domain/request.ts";
import * as Task from "#modules/tasks/03-domain/task.ts";
import { CurrentCaller } from "#shared/01-presentation/caller.middleware.ts";
import {
  hubStoreProblem,
  NotAllowed,
  requestLogProblem,
} from "#shared/01-presentation/problems.ts";
import {
  NoSuchFilingProblem,
  NoSuchTaskLinkProblem,
  NoSuchTaskProblem,
  NoSuchTodoProblem,
  NotASiblingProblem,
  SessionFiledElsewhereProblem,
  SubtaskOfSubtaskProblem,
} from "./problems.ts";
import type * as TasksApi from "./tasks.api.ts";

/** `after` as the API takes it: absent is the default place, `null` first, a sibling after it. */
const placeOf = <K>(after: K | null | undefined): Place<K> | undefined =>
  after === undefined
    ? undefined
    : after === null
      ? { _tag: "First" }
      : { _tag: "After", sibling: after };

const senderOf = (headers: {
  readonly "x-cota-machine"?: string | undefined;
  readonly "x-cota-session"?: string | undefined;
}) =>
  Effect.gen(function* () {
    const caller = yield* CurrentCaller;
    const machine = headers["x-cota-machine"] ?? "";
    return {
      by:
        caller._tag === "Owner" ? Task.owner : Task.hubKey(caller.hubKey.name),
      machine: machine === "" ? null : machine,
      session: headers["x-cota-session"] ?? null,
    } satisfies Sender;
  });

const subtaskOf = ({ subtasks: _, ...subtask }: Listing.TaskView) => subtask;

const taskOf = (view: Listing.TaskView) => ({
  ...view,
  subtasks: view.subtasks.map(subtaskOf),
});

const boardSessionOf = (session: ListedSession) => ({
  id: session.id,
  title: Option.getOrNull(Option.map(session.title, ({ text }) => text)),
  firstPrompt: Option.getOrNull(session.firstPrompt),
  activity: session.activity,
  clients: session.clients,
  machines: session.machines,
  projects: session.projects,
  startedAt: session.startedAt,
  endedAt: session.endedAt,
});

const changeOf = (change: Change) => ({
  ...change,
  by:
    change.by._tag === "Owner"
      ? { kind: "owner" as const }
      : { kind: "hub-key" as const, name: change.by.name },
});

const viewOf = ({ state }: Changed, number: number) =>
  Effect.fromResult(Listing.one(state, number)).pipe(Effect.orDie);

/** The id of the todo or link the one change of an add made. */
const addedId = ({ changes }: Changed): string => {
  const [made] = changes;
  return made?.what === "todo"
    ? made.todo
    : made?.what === "link"
      ? made.link
      : "";
};

const todoIn = ({ state }: Changed, id: string) => {
  const todo = state.todos.get(id);
  return todo === undefined
    ? Effect.die(`the todo ${id} is not in the state its change made`)
    : Effect.succeed(todo);
};

const linkIn = ({ state }: Changed, id: string) => {
  const link = state.links.get(id);
  return link === undefined
    ? Effect.die(`the link ${id} is not in the state its change made`)
    : Effect.succeed(Listing.linkViewOf(link));
};

const noSuchTask = ({ number }: Task.NoSuchTask) =>
  Effect.fail(
    new NoSuchTaskProblem({ detail: `There is no task or subtask ${number}.` }),
  );

const noSuchTodo = ({ id }: Task.NoSuchTodo) =>
  Effect.fail(
    new NoSuchTodoProblem({
      detail: `There is no todo ${JSON.stringify(id)}.`,
    }),
  );

const noSuchLink = ({ id }: Task.NoSuchLink) =>
  Effect.fail(
    new NoSuchTaskLinkProblem({
      detail: `There is no task link ${JSON.stringify(id)}.`,
    }),
  );

const noSuchFiling = ({ session }: Task.NoSuchFiling) =>
  Effect.fail(
    new NoSuchFilingProblem({
      detail: `The session ${JSON.stringify(session)} is filed under no task or subtask.`,
    }),
  );

const filedElsewhere = ({ session, under }: Task.SessionFiledElsewhere) =>
  Effect.fail(
    new SessionFiledElsewhereProblem({
      detail: `The session ${JSON.stringify(session)} is filed under ${under}; send move to move it.`,
    }),
  );

const subtaskOfSubtask = ({ task }: Task.SubtaskOfSubtask) =>
  Effect.fail(
    new SubtaskOfSubtaskProblem({
      detail: `${task} is a subtask, and a subtask has no subtasks.`,
    }),
  );

const notASibling = ({ sibling }: Task.NotASibling) =>
  Effect.fail(
    new NotASiblingProblem({
      detail: `${JSON.stringify(sibling)} is not another of the same list.`,
    }),
  );

const ownersAlone = ({ number }: Task.OwnersAlone) =>
  Effect.fail(
    new NotAllowed({
      detail: `Only the owner removes ${number}; a hub key sets it dropped.`,
    }),
  );

/**
 * Every refusal of the command, as a defect: each request can give only some
 * of them, and its handler answers those as its problems over these.
 */
const impossible = {
  NoSuchTask: Effect.die,
  NoSuchTodo: Effect.die,
  NoSuchLink: Effect.die,
  NoSuchFiling: Effect.die,
  SessionFiledElsewhere: Effect.die,
  SubtaskOfSubtask: Effect.die,
  NotASibling: Effect.die,
  OwnersAlone: Effect.die,
  HubStoreUnavailable: hubStoreProblem,
};

export const build = (
  handlers: HttpApiBuilder.Handlers.FromGroup<typeof TasksApi.group>,
) =>
  Effect.gen(function* () {
    const changeTasks = yield* ChangeTasks;
    const listTasks = yield* ListTasks;
    const readTask = yield* ReadTask;
    const readHistory = yield* ReadHistory;
    const readBoard = yield* ReadBoard;

    return handlers
      .handle("list", () =>
        listTasks.execute.pipe(
          Effect.map((tasks) => ({ tasks: tasks.map(taskOf) })),
          Effect.catchTag("HubStoreUnavailable", hubStoreProblem),
        ),
      )
      .handle("board", () =>
        readBoard.execute.pipe(
          Effect.map(({ tasks, sessions, unfiled }) => ({
            tasks: tasks.map(taskOf),
            sessions: sessions.map(boardSessionOf),
            unfiled: unfiled.map(boardSessionOf),
          })),
          Effect.catchTags({
            HubStoreUnavailable: hubStoreProblem,
            RequestLogUnavailable: requestLogProblem,
          }),
        ),
      )
      .handle("read", ({ params }) =>
        readTask.execute(params.number).pipe(
          Effect.map(taskOf),
          Effect.catchTags({
            HubStoreUnavailable: hubStoreProblem,
            NoSuchTask: noSuchTask,
          }),
        ),
      )
      .handle("make", ({ headers, payload }) =>
        Effect.gen(function* () {
          const changed = yield* changeTasks.execute(
            {
              _tag: "Make",
              task: payload.task ?? null,
              title: payload.title,
              notes: payload.notes ?? "",
              status: payload.status ?? "todo",
              place: placeOf(payload.after) ?? { _tag: "Last" },
            },
            yield* senderOf(headers),
          );
          return taskOf(yield* viewOf(changed, changed.state.lastNumber));
        }).pipe(
          Effect.catchTags({
            ...impossible,
            NoSuchTask: noSuchTask,
            SubtaskOfSubtask: subtaskOfSubtask,
            NotASibling: notASibling,
          }),
        ),
      )
      .handle("edit", ({ params, headers, payload }) =>
        Effect.gen(function* () {
          const changed = yield* changeTasks.execute(
            {
              _tag: "Edit",
              number: params.number,
              title: payload.title,
              notes: payload.notes,
              status: payload.status,
              place: placeOf(payload.after),
            },
            yield* senderOf(headers),
          );
          return taskOf(yield* viewOf(changed, params.number));
        }).pipe(
          Effect.catchTags({
            ...impossible,
            NoSuchTask: noSuchTask,
            NotASibling: notASibling,
          }),
        ),
      )
      .handle("remove", ({ params, headers }) =>
        Effect.gen(function* () {
          yield* changeTasks.execute(
            { _tag: "Remove", number: params.number },
            yield* senderOf(headers),
          );
        }).pipe(
          Effect.catchTags({
            ...impossible,
            NoSuchTask: noSuchTask,
            OwnersAlone: ownersAlone,
          }),
        ),
      )
      .handle("addTodo", ({ params, headers, payload }) =>
        Effect.gen(function* () {
          const changed = yield* changeTasks.execute(
            {
              _tag: "AddTodo",
              of: params.number,
              text: payload.text,
              ticked: payload.ticked ?? false,
              place: placeOf(payload.after) ?? { _tag: "Last" },
            },
            yield* senderOf(headers),
          );
          return yield* todoIn(changed, addedId(changed));
        }).pipe(
          Effect.catchTags({
            ...impossible,
            NoSuchTask: noSuchTask,
            NotASibling: notASibling,
          }),
        ),
      )
      .handle("editTodo", ({ params, headers, payload }) =>
        Effect.gen(function* () {
          const changed = yield* changeTasks.execute(
            {
              _tag: "EditTodo",
              id: params.id,
              text: payload.text,
              ticked: payload.ticked,
              place: placeOf(payload.after),
            },
            yield* senderOf(headers),
          );
          return yield* todoIn(changed, params.id);
        }).pipe(
          Effect.catchTags({
            ...impossible,
            NoSuchTodo: noSuchTodo,
            NotASibling: notASibling,
          }),
        ),
      )
      .handle("removeTodo", ({ params, headers }) =>
        Effect.gen(function* () {
          yield* changeTasks.execute(
            { _tag: "RemoveTodo", id: params.id },
            yield* senderOf(headers),
          );
        }).pipe(Effect.catchTags({ ...impossible, NoSuchTodo: noSuchTodo })),
      )
      .handle("attachLink", ({ params, headers, payload }) =>
        Effect.gen(function* () {
          const changed = yield* changeTasks.execute(
            {
              _tag: "AttachLink",
              of: params.number,
              url: payload.url,
              label: payload.label ?? "",
            },
            yield* senderOf(headers),
          );
          return yield* linkIn(changed, addedId(changed));
        }).pipe(Effect.catchTags({ ...impossible, NoSuchTask: noSuchTask })),
      )
      .handle("editLink", ({ params, headers, payload }) =>
        Effect.gen(function* () {
          const changed = yield* changeTasks.execute(
            {
              _tag: "EditLink",
              id: params.id,
              url: payload.url,
              label: payload.label,
            },
            yield* senderOf(headers),
          );
          return yield* linkIn(changed, params.id);
        }).pipe(Effect.catchTags({ ...impossible, NoSuchLink: noSuchLink })),
      )
      .handle("removeLink", ({ params, headers }) =>
        Effect.gen(function* () {
          yield* changeTasks.execute(
            { _tag: "RemoveLink", id: params.id },
            yield* senderOf(headers),
          );
        }).pipe(Effect.catchTags({ ...impossible, NoSuchLink: noSuchLink })),
      )
      .handle("file", ({ params, headers, payload }) =>
        Effect.gen(function* () {
          yield* changeTasks.execute(
            {
              _tag: "File",
              session: params.session,
              under: payload.under,
              move: payload.move ?? false,
            },
            yield* senderOf(headers),
          );
          return { session: params.session, under: payload.under };
        }).pipe(
          Effect.catchTags({
            ...impossible,
            NoSuchTask: noSuchTask,
            SessionFiledElsewhere: filedElsewhere,
          }),
        ),
      )
      .handle("unfile", ({ params, headers }) =>
        Effect.gen(function* () {
          yield* changeTasks.execute(
            { _tag: "Unfile", session: params.session },
            yield* senderOf(headers),
          );
        }).pipe(
          Effect.catchTags({ ...impossible, NoSuchFiling: noSuchFiling }),
        ),
      )
      .handle("history", ({ query }) =>
        readHistory
          .execute({
            task: query.task,
            owner: query.by === "owner",
            hubKey: query.hub_key,
            machine: query.machine,
            session: query.session,
            from: query.from,
            to: query.to,
            before: query.before,
            limit: query.limit ?? History.paging.defaultLimit,
          })
          .pipe(
            Effect.map((changes) => ({ changes: changes.map(changeOf) })),
            Effect.catchTags({
              HubStoreUnavailable: hubStoreProblem,
              NoSuchTask: noSuchTask,
            }),
          ),
      );
  });
