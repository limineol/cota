import { Context, DateTime, Duration, Effect, Layer } from "effect";
import {
  type ListedSession,
  ListSessions,
} from "#modules/request-log/02-application/queries/list-sessions.query.ts";
import type * as Listing from "#modules/tasks/03-domain/listing.ts";
import type { Activity } from "#shared/03-domain/activity.ts";
import type { HubStoreUnavailable } from "#shared/03-domain/hub-store.ts";
import type { RequestLogUnavailable } from "#shared/03-domain/request-log.ts";
import { ListTasks } from "./list-tasks.query.ts";

/** Longer than a session stays anything but idle after its last request ended (`docs/specs/tasks/spec.md`, Activity). */
const unfiledWithin = Duration.hours(25);

const waiting: ReadonlyArray<Activity> = ["asked", "stalled"];

export interface Board {
  readonly tasks: ReadonlyArray<Listing.TaskView>;
  readonly sessions: ReadonlyArray<ListedSession>;
  readonly unfiled: ReadonlyArray<ListedSession>;
}

export class ReadBoard extends Context.Service<
  ReadBoard,
  {
    /**
     * Every task; every session filed under a task or subtask that has a
     * traffic request, in order of id; and every session filed under none
     * with a traffic request started in the 25 hours before the clock whose
     * activity is asked or stalled, its latest traffic request first, ties by id.
     */
    readonly execute: Effect.Effect<
      Board,
      HubStoreUnavailable | RequestLogUnavailable
    >;
  }
>()("@cota/hub/tasks/ReadBoard") {}

const filedOf = (tasks: ReadonlyArray<Listing.TaskView>) =>
  new Set(
    tasks.flatMap((task) => [
      ...task.sessions,
      ...task.subtasks.flatMap(({ sessions }) => sessions),
    ]),
  );

export const layer: Layer.Layer<ReadBoard, never, ListTasks | ListSessions> =
  Layer.effect(
    ReadBoard,
    Effect.gen(function* () {
      const listTasks = yield* ListTasks;
      const listSessions = yield* ListSessions;
      return ReadBoard.of({
        execute: Effect.gen(function* () {
          const tasks = yield* listTasks.execute;
          const filed = filedOf(tasks);
          const now = yield* DateTime.now;
          const recent = yield* listSessions.startedIn({
            from: DateTime.subtractDuration(now, unfiledWithin),
            to: now,
          });
          const unfiledIds = recent.filter((id) => !filed.has(id));
          const listed = yield* listSessions.sessionsOf([
            ...filed,
            ...unfiledIds,
          ]);
          const byId = new Map(listed.map((session) => [session.id, session]));
          return {
            tasks,
            sessions: listed.filter(({ id }) => filed.has(id)),
            unfiled: unfiledIds.flatMap((id) => {
              const session = byId.get(id);
              return session !== undefined && waiting.includes(session.activity)
                ? [session]
                : [];
            }),
          };
        }).pipe(Effect.withSpan("ReadBoard.execute")),
      });
    }),
  );
