/** A task's or subtask's status, as the API writes it. */
export type Status = "todo" | "in-progress" | "done" | "dropped";

/** What a session is doing (`docs/specs/tasks/spec.md`, Activity), as the API writes it. */
export type Activity = "asked" | "your-turn" | "working" | "stalled" | "idle";

/** The activities in the order the board counts them: those waiting on the owner first. */
export const activities: ReadonlyArray<Activity> = [
  "asked",
  "stalled",
  "your-turn",
  "working",
  "idle",
];

/** What the board reads of a task or subtask. */
export interface Item {
  readonly number: number;
  readonly status: Status;
  readonly rank: string;
  readonly todos: ReadonlyArray<{ readonly ticked: boolean }>;
  readonly sessions: ReadonlyArray<string>;
}

export interface TaskItem<S extends Item = Item> extends Item {
  readonly subtasks: ReadonlyArray<S>;
}

/** Whether a status says the work is over: done or dropped. */
export const isClosed = (status: Status) =>
  status === "done" || status === "dropped";

/** Whether a session waits on the owner: asked you, or stalled. */
export const isWaiting = (activity: Activity) =>
  activity === "asked" || activity === "stalled";

const byRank = <I extends Item>(a: I, b: I) =>
  a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0;

/** The statuses in the order the board groups them: the work under way first, the closed last. */
export const statusOrder: ReadonlyArray<Status> = [
  "in-progress",
  "todo",
  "done",
  "dropped",
];

/** Tasks in rank order, each with its subtasks in rank order. */
export const ordered = <S extends Item, T extends TaskItem<S>>(
  tasks: ReadonlyArray<T>,
): ReadonlyArray<T> =>
  [...tasks]
    .sort(byRank)
    .map((task) => ({ ...task, subtasks: [...task.subtasks].sort(byRank) }));

/**
 * The board's groups (V48): one for each status a task has, in progress,
 * to do, done and dropped in that order, each holding its tasks in rank
 * order, each task with its subtasks in rank order.
 */
export const grouped = <S extends Item, T extends TaskItem<S>>(
  tasks: ReadonlyArray<T>,
): ReadonlyArray<{
  readonly status: Status;
  readonly tasks: ReadonlyArray<T>;
}> =>
  statusOrder.flatMap((status) => {
    const of = ordered<S, T>(tasks).filter((task) => task.status === status);
    return of.length === 0 ? [] : [{ status, tasks: of }];
  });

/** A task's sessions: its own, then each subtask's in the order given. */
export const sessionsOf = (task: TaskItem) => [
  ...task.sessions,
  ...task.subtasks.flatMap((subtask) => subtask.sessions),
];

/**
 * The waiting view (V49): every task with a session, its own or a
 * subtask's, that waits on the owner, in rank order whatever the time, each
 * with those sessions, asked you before stalled, then in the order of its
 * sessions. A session the board has no activity for waits for nothing.
 */
export const waitingOn = <S extends Item, T extends TaskItem<S>>(
  tasks: ReadonlyArray<T>,
  activityOf: (session: string) => Activity | undefined,
): ReadonlyArray<{
  readonly task: T;
  readonly waiting: ReadonlyArray<string>;
}> =>
  ordered<S, T>(tasks).flatMap((task) => {
    const sessions = sessionsOf(task);
    const waiting = (["asked", "stalled"] as const).flatMap((activity) =>
      sessions.filter((session) => activityOf(session) === activity),
    );
    return waiting.length === 0 ? [] : [{ task, waiting }];
  });

/** Ticked of all, of some todos. */
export interface Progress {
  readonly ticked: number;
  readonly all: number;
}

const progressOf = (todos: ReadonlyArray<{ readonly ticked: boolean }>) => ({
  ticked: todos.filter((todo) => todo.ticked).length,
  all: todos.length,
});

/** What the board counts of a task (V50). */
export interface Tally {
  /** The task's own todos. */
  readonly todos: Progress;
  /** Its subtasks' todos, together. */
  readonly subtaskTodos: Progress;
  /** Its sessions and its subtasks', each once, by activity; a session the board has no activity for is not counted. */
  readonly sessions: Readonly<Record<Activity, number>>;
}

export const tallyOf = (
  task: TaskItem,
  activityOf: (session: string) => Activity | undefined,
): Tally => {
  const sessions: Record<Activity, number> = {
    asked: 0,
    stalled: 0,
    "your-turn": 0,
    working: 0,
    idle: 0,
  };
  for (const session of new Set(sessionsOf(task))) {
    const activity = activityOf(session);
    if (activity !== undefined) sessions[activity] += 1;
  }
  return {
    todos: progressOf(task.todos),
    subtaskTodos: progressOf(task.subtasks.flatMap(({ todos }) => todos)),
    sessions,
  };
};

/**
 * Whether the board offers to set a task done (V51): it is not done or
 * dropped, it has a subtask or a todo, every subtask is done or dropped,
 * and every todo of it and of its subtasks is ticked.
 */
export const offersDone = (task: TaskItem) => {
  const todos = [
    ...task.todos,
    ...task.subtasks.flatMap((subtask) => subtask.todos),
  ];
  return (
    !isClosed(task.status) &&
    task.subtasks.length + todos.length > 0 &&
    task.subtasks.every((subtask) => isClosed(subtask.status)) &&
    todos.every((todo) => todo.ticked)
  );
};
