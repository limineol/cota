import { Context, DateTime, Effect, Layer } from "effect";
import {
  type Changed,
  TasksRepository,
} from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import { decide, type TaskRequest } from "#modules/tasks/03-domain/request.ts";
import type { Author, Refusal } from "#modules/tasks/03-domain/task.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";

/** Who sends a request, from which machine, and in which session they say. */
export interface Sender {
  readonly by: Author;
  readonly machine: string | null;
  readonly session: string | null;
}

export class ChangeTasks extends Context.Service<
  ChangeTasks,
  {
    /** Makes the changes one request decides, each stamped with its sender and the clock, or refuses it and changes nothing. */
    readonly execute: (
      request: TaskRequest,
      sender: Sender,
    ) => Effect.Effect<Changed, Refusal | HubStoreUnavailable>;
  }
>()("@cota/hub/tasks/ChangeTasks") {}

export const layer: Layer.Layer<ChangeTasks, never, TasksRepository> =
  Layer.effect(
    ChangeTasks,
    Effect.gen(function* () {
      const repository = yield* TasksRepository;
      return ChangeTasks.of({
        execute: Effect.fn("ChangeTasks.execute")(function* (
          request: TaskRequest,
          sender: Sender,
        ) {
          const at = yield* DateTime.now;
          return yield* repository.change(
            (state) => decide(state, request, sender.by),
            { ...sender, at },
          );
        }),
      });
    }),
  );
