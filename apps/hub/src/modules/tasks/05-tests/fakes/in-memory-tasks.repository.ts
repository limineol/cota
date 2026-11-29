import { Effect, Layer, Result } from "effect";
import { TasksRepository } from "#modules/tasks/02-application/interfaces/tasks.repository.ts";
import * as Change from "#modules/tasks/03-domain/change.ts";

/** `TasksRepository` in memory: the changes, and the state they add up to. */
export const layer: Layer.Layer<TasksRepository> = Layer.effect(
  TasksRepository,
  Effect.sync(() => {
    let state = Change.empty;
    const changes: Array<Change.Change> = [];
    return TasksRepository.of({
      state: Effect.sync(() => state),
      changes: Effect.sync(() => [...changes]),
      change: (decide, stamp) =>
        Effect.suspend(() => {
          const decided = decide(state);
          if (Result.isFailure(decided)) return Effect.fail(decided.failure);
          const made = Change.stamped(state, decided.success, stamp);
          changes.push(...made);
          state = Change.applied(state, made);
          return Effect.succeed({ changes: made, state });
        }),
    });
  }),
);
