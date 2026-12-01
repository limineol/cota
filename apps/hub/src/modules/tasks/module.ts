import { Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { Api } from "#api.ts";
import * as TasksHandlers from "#modules/tasks/01-presentation/tasks.handlers.ts";
import * as ChangeTasks from "#modules/tasks/02-application/commands/change-tasks.command.ts";
import * as ListTasks from "#modules/tasks/02-application/queries/list-tasks.query.ts";
import * as ReadBoard from "#modules/tasks/02-application/queries/read-board.query.ts";
import * as ReadHistory from "#modules/tasks/02-application/queries/read-history.query.ts";
import * as ReadTask from "#modules/tasks/02-application/queries/read-task.query.ts";
import * as SqliteTasks from "#modules/tasks/04-infrastructure/persistence/sqlite/sqlite-tasks.repository.ts";

/** The tasks module's tables in the hub store. */
export const steps = SqliteTasks.steps;

/** The tasks module's command and queries, over the repository given. */
export const overRepository = Layer.mergeAll(
  ChangeTasks.layer,
  ListTasks.layer,
  ReadTask.layer,
  ReadHistory.layer,
);

/** The tasks module's command and queries, over the hub store, and the board, which reads the request log's sessions. */
export const layer = ReadBoard.layer.pipe(
  Layer.provideMerge(overRepository),
  Layer.provide(SqliteTasks.layer),
);

/** The handlers of the `tasks` group. */
export const api = HttpApiBuilder.group(Api, "tasks", TasksHandlers.build);
