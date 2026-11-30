import { Context, Effect, Layer } from "effect";
import { TasksRepository } from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import * as Listing from "#modules/tasks/03-domain/listing.ts";
import type { NoSuchTask } from "#modules/tasks/03-domain/task.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";

export class ReadTask extends Context.Service<
  ReadTask,
  {
    /** One task or subtask, with its subtasks, todos, links and sessions. */
    readonly execute: (
      number: number,
    ) => Effect.Effect<Listing.TaskView, NoSuchTask | HubStoreUnavailable>;
  }
>()("@cota/hub/tasks/ReadTask") {}

export const layer: Layer.Layer<ReadTask, never, TasksRepository> =
  Layer.effect(
    ReadTask,
    Effect.gen(function* () {
      const repository = yield* TasksRepository;
      return ReadTask.of({
        execute: Effect.fn("ReadTask.execute")(function* (number: number) {
          return yield* Effect.fromResult(
            Listing.one(yield* repository.state, number),
          );
        }),
      });
    }),
  );
