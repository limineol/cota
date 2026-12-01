import { describe, expect, it } from "@effect/vitest";
import { Arbitrary, Schema } from "effect";
import {
  type Activity,
  grouped,
  type Item,
  offersDone,
  type Status,
  type TaskItem,
  tallyOf,
  waitingOn,
} from "./board.ts";

const int = (minimum: number, maximum: number) =>
  Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum, maximum })));

const pick = <A>(choices: ReadonlyArray<A>) =>
  int(0, choices.length - 1).pipe(
    Arbitrary.map((index) => choices[index] as A),
  );

const statuses: ReadonlyArray<Status> = [
  "todo",
  "in-progress",
  "done",
  "dropped",
];
const allActivities: ReadonlyArray<Activity> = [
  "asked",
  "your-turn",
  "working",
  "stalled",
  "idle",
];
const sessionIds = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];

const todosOf = Arbitrary.array(
  Arbitrary.all({ ticked: Arbitrary.schema(Schema.Boolean) }),
  {
    maxLength: 4,
  },
);

const itemOf = Arbitrary.all({
  status: pick(statuses),
  todos: todosOf,
  sessions: Arbitrary.array(pick(sessionIds), { maxLength: 3 }).pipe(
    Arbitrary.map((ids) => [...new Set(ids)]),
  ),
});

/** Ranks as the hub gives them: base-36 digits, never ending in 0, all different in one list, in no order of their own. */
const ranksOf = (count: number) =>
  Arbitrary.array(int(0, 46_655), { minLength: count, maxLength: count }).pipe(
    Arbitrary.map((keys) =>
      keys.map(
        (key, index) =>
          `${key.toString(36).padStart(3, "0")}${index.toString(36)}z`,
      ),
    ),
  );

const tasksOf = Arbitrary.array(
  Arbitrary.all({
    item: itemOf,
    subtasks: Arbitrary.array(itemOf, { maxLength: 3 }),
  }),
  { maxLength: 6 },
).pipe(
  Arbitrary.flatMap((drafts) =>
    Arbitrary.all({
      ranks: ranksOf(drafts.length),
      subtaskRanks: ranksOf(
        drafts.reduce((sum, d) => sum + d.subtasks.length, 0) + 1,
      ),
    }).pipe(
      Arbitrary.map(({ ranks, subtaskRanks }) => {
        let number = 1;
        let subtaskRank = 0;
        return drafts.map(
          (draft, index): TaskItem => ({
            ...draft.item,
            number: number++,
            rank: ranks[index] ?? "z",
            subtasks: draft.subtasks.map(
              (subtask): Item => ({
                ...subtask,
                number: number++,
                rank: subtaskRanks[subtaskRank++] ?? "z",
              }),
            ),
          }),
        );
      }),
    ),
  ),
);

const activitiesOf = Arbitrary.array(
  pick<Activity | undefined>([...allActivities, undefined]),
  {
    minLength: sessionIds.length,
    maxLength: sessionIds.length,
  },
).pipe(
  Arbitrary.map((chosen) => {
    const map = new Map(sessionIds.map((id, at) => [id, chosen[at]]));
    return (session: string) => map.get(session);
  }),
);

/** The order of the board's groups, as the dashboard spec says, apart from the code under test. */
const boardStatuses: ReadonlyArray<Status> = [
  "in-progress",
  "todo",
  "done",
  "dropped",
];

/** Done and dropped, as the tasks spec says, apart from the code under test. */
const isClosed = (status: Status) => status === "done" || status === "dropped";

const ranks = (items: ReadonlyArray<Item>) => items.map(({ rank }) => rank);
const sorted = (values: ReadonlyArray<string>) =>
  [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

describe("the board", () => {
  it.prop(
    "V48: the board groups the tasks by status, in progress, to do, done, dropped, with no group empty, each in rank order with its subtasks in rank order",
    [tasksOf],
    ([tasks]) => {
      const groups = grouped(tasks);
      expect(groups.map(({ status }) => status)).toEqual(
        boardStatuses.filter((status) =>
          tasks.some((task) => task.status === status),
        ),
      );
      for (const group of groups) {
        expect(ranks(group.tasks)).toEqual(
          sorted(ranks(tasks.filter((task) => task.status === group.status))),
        );
      }
      const shown = groups.flatMap((group) => group.tasks);
      expect(sorted(ranks(shown))).toEqual(sorted(ranks(tasks)));
      for (const task of shown) {
        const given = tasks.find(({ number }) => number === task.number);
        expect(ranks(task.subtasks)).toEqual(
          sorted(ranks(given?.subtasks ?? [])),
        );
      }
    },
  );

  it.prop(
    "V49: the waiting view holds exactly the tasks with a session of their own or a subtask's asked you or stalled, in rank order, each with those sessions, asked you first",
    [tasksOf, activitiesOf],
    ([tasks, activityOf]) => {
      const view = waitingOn(tasks, activityOf);
      const waits = (session: string) => {
        const activity = activityOf(session);
        return activity === "asked" || activity === "stalled";
      };
      const expected = sorted(
        ranks(
          tasks.filter((task) =>
            [task, ...task.subtasks].some((item) => item.sessions.some(waits)),
          ),
        ),
      );
      expect(view.map(({ task }) => task.rank)).toEqual(expected);
      for (const { task, waiting } of view) {
        const all = [task, ...task.subtasks].flatMap(
          ({ sessions }) => sessions,
        );
        expect(waiting).toEqual([
          ...all.filter((session) => activityOf(session) === "asked"),
          ...all.filter((session) => activityOf(session) === "stalled"),
        ]);
      }
    },
  );

  it.prop(
    "V50: a task's sessions are counted once each by activity, its own and its subtasks', and its todos apart from its subtasks'",
    [tasksOf, activitiesOf],
    ([tasks, activityOf]) => {
      for (const task of tasks) {
        const tally = tallyOf(task, activityOf);
        const sessions = new Set(
          [task, ...task.subtasks].flatMap(({ sessions }) => sessions),
        );
        for (const activity of allActivities) {
          expect(tally.sessions[activity]).toBe(
            [...sessions].filter((session) => activityOf(session) === activity)
              .length,
          );
        }
        expect(tally.todos).toEqual({
          ticked: task.todos.filter(({ ticked }) => ticked).length,
          all: task.todos.length,
        });
        const theirs = task.subtasks.flatMap(({ todos }) => todos);
        expect(tally.subtaskTodos).toEqual({
          ticked: theirs.filter(({ ticked }) => ticked).length,
          all: theirs.length,
        });
      }
    },
  );

  it.prop(
    "V51: done is offered exactly for a task still open that has something to finish and nothing left: no open subtask and no unticked todo",
    [tasksOf],
    ([tasks]) => {
      for (const task of tasks) {
        const left =
          task.subtasks.filter((subtask) => !isClosed(subtask.status)).length +
          [task, ...task.subtasks]
            .flatMap(({ todos }) => todos)
            .filter(({ ticked }) => !ticked).length;
        const something =
          task.subtasks.length +
          [task, ...task.subtasks].flatMap(({ todos }) => todos).length;
        expect(offersDone(task)).toBe(
          !isClosed(task.status) && something > 0 && left === 0,
        );
      }
    },
  );
});
