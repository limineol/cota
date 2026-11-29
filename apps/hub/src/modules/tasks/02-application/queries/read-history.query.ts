import { Context, Effect, Layer } from "effect";
import { TasksRepository } from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import type { Change } from "#modules/tasks/03-domain/change.ts";
import * as History from "#modules/tasks/03-domain/history.ts";
import type { NoSuchTask } from "#modules/tasks/03-domain/task.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";

export class ReadHistory extends Context.Service<
  ReadHistory,
  {
    /** A task's history, or the hub's, narrowed by the selection, newest first. */
    readonly execute: (
      selection: History.Selection,
    ) => Effect.Effect<ReadonlyArray<Change>, NoSuchTask | HubStoreUnavailable>;
  }
>()("@cota/hub/tasks/ReadHistory") {}

export const layer: Layer.Layer<ReadHistory, never, TasksRepository> =
  Layer.effect(
    ReadHistory,
    Effect.gen(function* () {
      const repository = yield* TasksRepository;
      return ReadHistory.of({
        execute: Effect.fn("ReadHistory.execute")(function* (
          selection: History.Selection,
        ) {
          return yield* Effect.fromResult(
            History.historyOf(yield* repository.changes, selection),
          );
        }),
      });
    }),
  );
