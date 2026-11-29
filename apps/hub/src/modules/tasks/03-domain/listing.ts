import { Result } from "effect";
import type { State } from "./change.ts";
import * as Link from "./link.ts";
import { itemsUnder, linksOf, sessionsUnder, todosOf } from "./request.ts";
import {
  type Item,
  type Link as LinkItem,
  NoSuchTask,
  type Todo,
} from "./task.ts";

export interface LinkView {
  readonly id: string;
  readonly of: number;
  readonly url: string;
  readonly label: string;
  readonly kind: Link.Kind;
  readonly shown: string;
}

/** A task or subtask with what belongs to it; a subtask's `subtasks` is empty. */
export interface TaskView extends Item {
  readonly subtasks: ReadonlyArray<TaskView>;
  readonly todos: ReadonlyArray<Todo>;
  readonly links: ReadonlyArray<LinkView>;
  readonly sessions: ReadonlyArray<string>;
}

export const linkViewOf = (link: LinkItem): LinkView => ({
  ...link,
  kind: Link.readingOf(link.url).kind,
  shown: Link.shownOf(link.url, link.label),
});

const viewOf = (state: State, item: Item): TaskView => ({
  ...item,
  subtasks:
    item.task === null
      ? itemsUnder(state, item.number).map((subtask) => viewOf(state, subtask))
      : [],
  todos: todosOf(state, item.number),
  links: linksOf(state, item.number).map(linkViewOf),
  sessions: sessionsUnder(state, item.number),
});

/** Every task in rank order, each with its subtasks in rank order. */
export const listed = (state: State): ReadonlyArray<TaskView> =>
  itemsUnder(state, null).map((task) => viewOf(state, task));

/** One task or subtask with what belongs to it. */
export const one = (
  state: State,
  number: number,
): Result.Result<TaskView, NoSuchTask> => {
  const item = state.items.get(number);
  return item === undefined
    ? Result.fail(new NoSuchTask({ number }))
    : Result.succeed(viewOf(state, item));
};
