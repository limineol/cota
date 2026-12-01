import { Schema, Tuple } from "effect";
import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
} from "effect/http-api";
import { Edit } from "#modules/tasks/03-domain/change.ts";
import { paging } from "#modules/tasks/03-domain/history.ts";
import { Kind } from "#modules/tasks/03-domain/link.ts";
import {
  Label,
  Notes,
  SessionId,
  Status,
  TaskNumber,
  Title,
  TodoText,
  Url,
} from "#modules/tasks/03-domain/task.ts";
import {
  CallerMiddleware,
  mayCall,
} from "#shared/01-presentation/caller.middleware.ts";
import { JsonBody } from "#shared/01-presentation/json-body.middleware.ts";
import {
  HubStoreProblem,
  NotAllowed,
  RequestLogProblem,
} from "#shared/01-presentation/problems.ts";
import { Activity } from "#shared/03-domain/activity.ts";
import {
  NoSuchFilingProblem,
  NoSuchTaskLinkProblem,
  NoSuchTaskProblem,
  NoSuchTodoProblem,
  NotASiblingProblem,
  SessionFiledElsewhereProblem,
  SubtaskOfSubtaskProblem,
} from "./problems.ts";

const Time = Schema.DateTimeUtcFromString;

export const Todo = Schema.Struct({
  id: Schema.String,
  of: Schema.Int,
  text: Schema.String,
  ticked: Schema.Boolean,
  rank: Schema.String,
}).annotate({ identifier: "Todo" });

export const TaskLink = Schema.Struct({
  id: Schema.String,
  of: Schema.Int,
  url: Schema.String,
  label: Schema.String,
  kind: Kind,
  shown: Schema.String,
}).annotate({ identifier: "TaskLink" });

const taskFields = {
  number: Schema.Int,
  task: Schema.NullOr(Schema.Int),
  title: Schema.String,
  notes: Schema.String,
  status: Status,
  rank: Schema.String,
  todos: Schema.Array(Todo),
  links: Schema.Array(TaskLink),
  sessions: Schema.Array(Schema.String),
};

export const Subtask = Schema.Struct(taskFields).annotate({
  identifier: "Subtask",
});

export const Task = Schema.Struct({
  ...taskFields,
  subtasks: Schema.Array(Subtask),
}).annotate({ identifier: "Task" });

export const Filing = Schema.Struct({
  session: Schema.String,
  under: Schema.Int,
}).annotate({ identifier: "Filing" });

export const TaskAuthor = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("owner") }),
  Schema.Struct({ kind: Schema.Literal("hub-key"), name: Schema.String }),
]).annotate({ identifier: "TaskAuthor" });

export const TaskChange = Edit.mapMembers(
  Tuple.map(
    Schema.fieldsAssign({
      id: Schema.Int,
      at: Time,
      by: TaskAuthor,
      machine: Schema.NullOr(Schema.String),
      session: Schema.NullOr(Schema.String),
    }),
  ),
).annotate({ identifier: "TaskChange" });

export const BoardSession = Schema.Struct({
  id: Schema.String,
  title: Schema.NullOr(Schema.String),
  firstPrompt: Schema.NullOr(Schema.String),
  activity: Activity,
  clients: Schema.Array(Schema.String),
  machines: Schema.Array(Schema.String),
  projects: Schema.Array(Schema.String),
  startedAt: Time,
  endedAt: Time,
}).annotate({ identifier: "BoardSession" });

export const Board = Schema.Struct({
  tasks: Schema.Array(Task),
  sessions: Schema.Array(BoardSession),
  unfiled: Schema.Array(BoardSession),
}).annotate({ identifier: "Board" });

/** The tag of the request that made a change, and the session its sender says it was made in. */
const sender = {
  "x-cota-machine": Schema.optional(Schema.String),
  "x-cota-session": Schema.optional(SessionId),
};

const numbered = { number: TaskNumber };

const list = HttpApiEndpoint.get("list", "/tasks", {
  success: Schema.Struct({ tasks: Schema.Array(Task) }),
  error: HubStoreProblem,
}).annotateMerge(mayCall("reader"));

const read = HttpApiEndpoint.get("read", "/tasks/:number", {
  params: numbered,
  success: Task,
  error: [NoSuchTaskProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const make = HttpApiEndpoint.post("make", "/tasks", {
  headers: sender,
  payload: Schema.Struct({
    title: Title,
    notes: Schema.optional(Notes),
    status: Schema.optional(Status),
    task: Schema.optional(Schema.NullOr(TaskNumber)),
    after: Schema.optional(Schema.NullOr(TaskNumber)),
  }),
  success: Task,
  error: [
    NoSuchTaskProblem,
    SubtaskOfSubtaskProblem,
    NotASiblingProblem,
    HubStoreProblem,
  ],
}).annotateMerge(mayCall("reader"));

const edit = HttpApiEndpoint.patch("edit", "/tasks/:number", {
  params: numbered,
  headers: sender,
  payload: Schema.Struct({
    title: Schema.optional(Title),
    notes: Schema.optional(Notes),
    status: Schema.optional(Status),
    after: Schema.optional(Schema.NullOr(TaskNumber)),
  }),
  success: Task,
  error: [NoSuchTaskProblem, NotASiblingProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const remove = HttpApiEndpoint.delete("remove", "/tasks/:number", {
  params: numbered,
  headers: sender,
  success: HttpApiSchema.NoContent,
  error: [NoSuchTaskProblem, NotAllowed, HubStoreProblem],
}).annotateMerge(mayCall("owner"));

const addTodo = HttpApiEndpoint.post("addTodo", "/tasks/:number/todos", {
  params: numbered,
  headers: sender,
  payload: Schema.Struct({
    text: TodoText,
    ticked: Schema.optional(Schema.Boolean),
    after: Schema.optional(Schema.NullOr(Schema.String)),
  }),
  success: Todo,
  error: [NoSuchTaskProblem, NotASiblingProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const editTodo = HttpApiEndpoint.patch("editTodo", "/todos/:id", {
  params: { id: Schema.String },
  headers: sender,
  payload: Schema.Struct({
    text: Schema.optional(TodoText),
    ticked: Schema.optional(Schema.Boolean),
    after: Schema.optional(Schema.NullOr(Schema.String)),
  }),
  success: Todo,
  error: [NoSuchTodoProblem, NotASiblingProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const removeTodo = HttpApiEndpoint.delete("removeTodo", "/todos/:id", {
  params: { id: Schema.String },
  headers: sender,
  success: HttpApiSchema.NoContent,
  error: [NoSuchTodoProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const attachLink = HttpApiEndpoint.post("attachLink", "/tasks/:number/links", {
  params: numbered,
  headers: sender,
  payload: Schema.Struct({ url: Url, label: Schema.optional(Label) }),
  success: TaskLink,
  error: [NoSuchTaskProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const editLink = HttpApiEndpoint.patch("editLink", "/task-links/:id", {
  params: { id: Schema.String },
  headers: sender,
  payload: Schema.Struct({
    url: Schema.optional(Url),
    label: Schema.optional(Label),
  }),
  success: TaskLink,
  error: [NoSuchTaskLinkProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const removeLink = HttpApiEndpoint.delete("removeLink", "/task-links/:id", {
  params: { id: Schema.String },
  headers: sender,
  success: HttpApiSchema.NoContent,
  error: [NoSuchTaskLinkProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const file = HttpApiEndpoint.put("file", "/filings/:session", {
  params: { session: SessionId },
  headers: sender,
  payload: Schema.Struct({
    under: TaskNumber,
    move: Schema.optional(Schema.Boolean),
  }),
  success: Filing,
  error: [NoSuchTaskProblem, SessionFiledElsewhereProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const unfile = HttpApiEndpoint.delete("unfile", "/filings/:session", {
  params: { session: SessionId },
  headers: sender,
  success: HttpApiSchema.NoContent,
  error: [NoSuchFilingProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

const board = HttpApiEndpoint.get("board", "/board", {
  success: Board,
  error: [HubStoreProblem, RequestLogProblem],
}).annotateMerge(mayCall("reader"));

const history = HttpApiEndpoint.get("history", "/task-changes", {
  query: {
    task: Schema.optional(TaskNumber),
    by: Schema.optional(Schema.Literal("owner")),
    hub_key: Schema.optional(Schema.String),
    machine: Schema.optional(Schema.String),
    session: Schema.optional(Schema.String),
    from: Schema.optional(Time),
    to: Schema.optional(Time),
    before: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))),
    limit: Schema.optional(
      Schema.Int.check(
        Schema.isBetween({ minimum: 1, maximum: paging.mostLimit }),
      ),
    ),
  },
  success: Schema.Struct({ changes: Schema.Array(TaskChange) }),
  error: [NoSuchTaskProblem, HubStoreProblem],
}).annotateMerge(mayCall("reader"));

/** The owner's tasks, subtasks, todos, links and filed sessions, and every change made to them (`docs/specs/tasks/spec.md`). */
export const group = HttpApiGroup.make("tasks")
  .add(
    list,
    read,
    make,
    edit,
    remove,
    addTodo,
    editTodo,
    removeTodo,
    attachLink,
    editLink,
    removeLink,
    file,
    unfile,
    history,
    board,
  )
  .middleware(CallerMiddleware)
  .middleware(JsonBody)
  .middleware(HttpApiMiddleware.ProblemDetails)
  .prefix("/api");
