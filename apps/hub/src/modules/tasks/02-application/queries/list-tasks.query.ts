import { Context, Effect, Layer } from "effect";
import { TasksRepository } from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import * as Listing from "#modules/tasks/03-domain/listing.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";

export class ListTasks extends Context.Service<
  ListTasks,
  {
    /** Every task in rank order, each with its subtasks, todos, links and sessions. */
    readonly execute: Effect.Effect<
      ReadonlyArray<Listing.TaskView>,
      HubStoreUnavailable
    >;
  }
>()("@cota/hub/tasks/ListTasks") {}

export const layer: Layer.Layer<ListTasks, never, TasksRepository> =
  Layer.effect(
    ListTasks,
    Effect.gen(function* () {
      const repository = yield* TasksRepository;
      return ListTasks.of({
        execute: Effect.gen(function* () {
          return Listing.listed(yield* repository.state);
        }).pipe(Effect.withSpan("ListTasks.execute")),
      });
    }),
  );
