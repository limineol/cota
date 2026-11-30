import { Context, type Effect, type Result } from "effect";
import type {
  Change,
  Edit,
  Stamp,
  State,
} from "#modules/tasks/03-domain/change.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";

export interface Changed {
  readonly changes: ReadonlyArray<Change>;
  /** The state the changes made. */
  readonly state: State;
}

/** The tasks, subtasks, todos, links and filings, and every change that made them. */
export class TasksRepository extends Context.Service<
  TasksRepository,
  {
    readonly state: Effect.Effect<State, HubStoreUnavailable>;
    /** Every change, in order of id. */
    readonly changes: Effect.Effect<ReadonlyArray<Change>, HubStoreUnavailable>;
    /**
     * Decides the edits from the state as it is and stores them as changes
     * with the state they make, in one transaction, so no other change comes
     * between; a refusal stores nothing.
     */
    readonly change: <E>(
      decide: (state: State) => Result.Result<ReadonlyArray<Edit>, E>,
      stamp: Stamp,
    ) => Effect.Effect<Changed, E | HubStoreUnavailable>;
  }
>()("@cota/hub/tasks/TasksRepository") {}
