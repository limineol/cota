import { DateTime, Result } from "effect";
import type { Change } from "./change.ts";
import { NoSuchTask } from "./task.ts";

/** The changes a history is narrowed to; every condition given must hold. */
export interface Selection {
  /** A task's or subtask's history; every change when absent. */
  readonly task?: number | undefined;
  /** Only the owner's changes. */
  readonly owner?: boolean | undefined;
  /** Only the changes of the hub key of this name. */
  readonly hubKey?: string | undefined;
  readonly machine?: string | undefined;
  readonly session?: string | undefined;
  /** Changes stored at or after this instant. */
  readonly from?: DateTime.Utc | undefined;
  /** Changes stored before this instant. */
  readonly to?: DateTime.Utc | undefined;
  /** Changes whose id is below this one: the next page of a history. */
  readonly before?: number | undefined;
  readonly limit: number;
}

export const paging = { defaultLimit: 100, mostLimit: 1_000 } as const;

/** The numbers whose changes are a task's history: its own and its subtasks', removed ones included. */
const numbersOf = (changes: ReadonlyArray<Change>, task: number) =>
  new Set([
    task,
    ...changes.flatMap((change) =>
      change.what === "task" && change.after?.task === task ? [change.of] : [],
    ),
  ]);

const isMade = (changes: ReadonlyArray<Change>, number: number) =>
  changes.some(
    (change) =>
      change.what === "task" && change.of === number && change.before === null,
  );

const belongsTo = (numbers: ReadonlySet<number>) => (change: Change) =>
  numbers.has(change.of) ||
  (change.what === "filing" &&
    change.before !== null &&
    numbers.has(change.before));

const matches = (selection: Selection) => (change: Change) =>
  (selection.owner !== true || change.by._tag === "Owner") &&
  (selection.hubKey === undefined ||
    (change.by._tag === "HubKey" && change.by.name === selection.hubKey)) &&
  (selection.machine === undefined || change.machine === selection.machine) &&
  (selection.session === undefined || change.session === selection.session) &&
  (selection.from === undefined ||
    DateTime.isGreaterThanOrEqualTo(change.at, selection.from)) &&
  (selection.to === undefined ||
    DateTime.isLessThan(change.at, selection.to)) &&
  (selection.before === undefined || change.id < selection.before);

/**
 * A task's history, its changes and its subtasks' with every move away from
 * either, or the hub's, every change; narrowed by the selection, newest
 * first, at most `limit` of them.
 */
export const historyOf = (
  changes: ReadonlyArray<Change>,
  selection: Selection,
): Result.Result<ReadonlyArray<Change>, NoSuchTask> => {
  const { task } = selection;
  if (task !== undefined && !isMade(changes, task)) {
    return Result.fail(new NoSuchTask({ number: task }));
  }
  const ofTask =
    task === undefined ? () => true : belongsTo(numbersOf(changes, task));
  return Result.succeed(
    changes
      .filter((change) => ofTask(change) && matches(selection)(change))
      .sort((one, other) => other.id - one.id)
      .slice(0, selection.limit),
  );
};
