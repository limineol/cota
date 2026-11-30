import { Result } from "effect";
import { compareText } from "#shared/03-domain/text.ts";
import type { Edit, State } from "./change.ts";
import * as Rank from "./rank.ts";
import {
  type Author,
  type Fields,
  type Item,
  type Link,
  type LinkFields,
  NoSuchFiling,
  NoSuchLink,
  NoSuchTask,
  NoSuchTodo,
  NotASibling,
  OwnersAlone,
  type Refusal,
  SessionFiledElsewhere,
  type Status,
  SubtaskOfSubtask,
  type Todo,
  type TodoFields,
  wellFormed,
} from "./task.ts";

/** Where in its list a task, subtask or todo goes: first, last, or right after a sibling. */
export type Place<K> =
  | { readonly _tag: "First" }
  | { readonly _tag: "Last" }
  | { readonly _tag: "After"; readonly sibling: K };

/** One call of a tasks' endpoint that changes something, in the domain's terms. */
export type TaskRequest =
  | {
      readonly _tag: "Make";
      readonly task: number | null;
      readonly title: string;
      readonly notes: string;
      readonly status: Status;
      readonly place: Place<number>;
    }
  | {
      readonly _tag: "Edit";
      readonly number: number;
      readonly title?: string | undefined;
      readonly notes?: string | undefined;
      readonly status?: Status | undefined;
      readonly place?: Place<number> | undefined;
    }
  | { readonly _tag: "Remove"; readonly number: number }
  | {
      readonly _tag: "AddTodo";
      readonly of: number;
      readonly text: string;
      readonly ticked: boolean;
      readonly place: Place<string>;
    }
  | {
      readonly _tag: "EditTodo";
      readonly id: string;
      readonly text?: string | undefined;
      readonly ticked?: boolean | undefined;
      readonly place?: Place<string> | undefined;
    }
  | { readonly _tag: "RemoveTodo"; readonly id: string }
  | {
      readonly _tag: "AttachLink";
      readonly of: number;
      readonly url: string;
      readonly label: string;
    }
  | {
      readonly _tag: "EditLink";
      readonly id: string;
      readonly url?: string | undefined;
      readonly label?: string | undefined;
    }
  | { readonly _tag: "RemoveLink"; readonly id: string }
  | {
      readonly _tag: "File";
      readonly session: string;
      readonly under: number;
      readonly move: boolean;
    }
  | { readonly _tag: "Unfile"; readonly session: string };

type Decision = Result.Result<ReadonlyArray<Edit>, Refusal>;

const byRank = <A extends { readonly rank: string }>(one: A, other: A) =>
  compareText(one.rank, other.rank);

/** The tasks, or one task's subtasks, in rank order. */
export const itemsUnder = (
  state: State,
  task: number | null,
): ReadonlyArray<Item> =>
  [...state.items.values()].filter((item) => item.task === task).sort(byRank);

/** A task's or subtask's todos in rank order. */
export const todosOf = (state: State, of: number): ReadonlyArray<Todo> =>
  [...state.todos.values()].filter((todo) => todo.of === of).sort(byRank);

/** A task's or subtask's links in the order they were attached. */
export const linksOf = (state: State, of: number): ReadonlyArray<Link> =>
  [...state.links.values()]
    .filter((link) => link.of === of)
    .sort((one, other) => Number(one.id) - Number(other.id));

/** The sessions filed under a task or subtask, in order of id. */
export const sessionsUnder = (
  state: State,
  under: number,
): ReadonlyArray<string> =>
  [...state.filings.entries()]
    .filter(([, number]) => number === under)
    .map(([session]) => session)
    .sort(compareText);

/**
 * Where a placed one goes among its siblings (itself left out, in rank
 * order): its index among them and the rank between its new neighbours.
 */
const placed = <K, A extends { readonly rank: string }>(
  siblings: ReadonlyArray<A>,
  keyOf: (sibling: A) => K,
  place: Place<K>,
): Result.Result<
  { readonly index: number; readonly rank: string },
  NotASibling
> => {
  const index =
    place._tag === "First"
      ? 0
      : place._tag === "Last"
        ? siblings.length
        : siblings.findIndex((sibling) => keyOf(sibling) === place.sibling) + 1;
  if (index === 0 && place._tag === "After") {
    return Result.fail(new NotASibling({ sibling: String(place.sibling) }));
  }
  return Result.succeed({
    index,
    rank: Rank.between(
      siblings[index - 1]?.rank ?? null,
      siblings[index]?.rank ?? null,
    ),
  });
};

/** The rank a moved one takes, or its own when the place leaves it where it is. */
const movedRank = <K, A extends { readonly rank: string }>(
  siblings: ReadonlyArray<A>,
  keyOf: (sibling: A) => K,
  self: A,
  place: Place<K>,
): Result.Result<string, NotASibling> => {
  const others = siblings.filter((sibling) => sibling !== self);
  const where = placed(others, keyOf, place);
  if (Result.isFailure(where)) return Result.fail(where.failure);
  const now = others.filter((other) => byRank(other, self) < 0).length;
  return Result.succeed(
    where.success.index === now ? self.rank : where.success.rank,
  );
};

const fieldsOf = ({ number: _, ...fields }: Item): Fields => fields;

const todoFieldsOf = ({ text, ticked, rank }: Todo): TodoFields => ({
  text,
  ticked,
  rank,
});

const linkFieldsOf = ({ url, label }: Link): LinkFields => ({ url, label });

const sameTodo = (one: TodoFields, other: TodoFields) =>
  one.text === other.text &&
  one.ticked === other.ticked &&
  one.rank === other.rank;

const itemOf = (state: State, number: number) => {
  const item = state.items.get(number);
  return item === undefined
    ? Result.fail(new NoSuchTask({ number }))
    : Result.succeed(item);
};

/** The changes that remove one task or subtask and what belongs to it, its own removal last. */
const removalOf = (state: State, item: Item): ReadonlyArray<Edit> => [
  ...todosOf(state, item.number).map(
    (todo): Edit => ({
      what: "todo",
      of: item.number,
      todo: todo.id,
      before: todoFieldsOf(todo),
      after: null,
    }),
  ),
  ...linksOf(state, item.number).map(
    (link): Edit => ({
      what: "link",
      of: item.number,
      link: link.id,
      before: linkFieldsOf(link),
      after: null,
    }),
  ),
  ...sessionsUnder(state, item.number).map(
    (session): Edit => ({
      what: "filing",
      of: item.number,
      filing: session,
      before: item.number,
      after: null,
    }),
  ),
  { what: "task", of: item.number, before: fieldsOf(item), after: null },
];

const make = (
  state: State,
  request: Extract<TaskRequest, { _tag: "Make" }>,
): Decision =>
  Result.gen(function* () {
    if (request.task !== null) {
      const parent = yield* itemOf(state, request.task);
      if (parent.task !== null) {
        return yield* Result.fail(
          new SubtaskOfSubtask({ task: parent.number }),
        );
      }
    }
    const { rank } = yield* placed(
      itemsUnder(state, request.task),
      ({ number }) => number,
      request.place,
    );
    return [
      {
        what: "task",
        of: state.lastNumber + 1,
        before: null,
        after: {
          task: request.task,
          title: wellFormed(request.title),
          notes: wellFormed(request.notes),
          status: request.status,
          rank,
        },
      },
    ];
  });

const edit = (
  state: State,
  request: Extract<TaskRequest, { _tag: "Edit" }>,
): Decision =>
  Result.gen(function* () {
    const item = yield* itemOf(state, request.number);
    const edits: Array<Edit> = [];
    const of = item.number;
    if (request.title !== undefined) {
      const title = wellFormed(request.title);
      if (title !== item.title) {
        edits.push({ what: "title", of, before: item.title, after: title });
      }
    }
    if (request.notes !== undefined) {
      const notes = wellFormed(request.notes);
      if (notes !== item.notes) {
        edits.push({ what: "notes", of, before: item.notes, after: notes });
      }
    }
    if (request.status !== undefined && request.status !== item.status) {
      edits.push({
        what: "status",
        of,
        before: item.status,
        after: request.status,
      });
    }
    if (request.place !== undefined) {
      const rank = yield* movedRank(
        itemsUnder(state, item.task),
        ({ number }) => number,
        item,
        request.place,
      );
      if (rank !== item.rank) {
        edits.push({ what: "rank", of, before: item.rank, after: rank });
      }
    }
    return edits;
  });

const remove = (state: State, number: number, author: Author): Decision =>
  Result.gen(function* () {
    if (author._tag !== "Owner") {
      return yield* Result.fail(new OwnersAlone({ number }));
    }
    const item = yield* itemOf(state, number);
    const subtasks = item.task === null ? itemsUnder(state, item.number) : [];
    return [
      ...subtasks.flatMap((subtask) => removalOf(state, subtask)),
      ...removalOf(state, item),
    ];
  });

const todoOf = (state: State, id: string) => {
  const todo = state.todos.get(id);
  return todo === undefined
    ? Result.fail(new NoSuchTodo({ id }))
    : Result.succeed(todo);
};

const linkOf = (state: State, id: string) => {
  const link = state.links.get(id);
  return link === undefined
    ? Result.fail(new NoSuchLink({ id }))
    : Result.succeed(link);
};

/** The id the next change gives the todo or link it adds: that change's id, as text. */
const nextId = (state: State): string => String(state.lastChange + 1);

const addTodo = (
  state: State,
  request: Extract<TaskRequest, { _tag: "AddTodo" }>,
): Decision =>
  Result.gen(function* () {
    yield* itemOf(state, request.of);
    const { rank } = yield* placed(
      todosOf(state, request.of),
      ({ id }) => id,
      request.place,
    );
    return [
      {
        what: "todo",
        of: request.of,
        todo: nextId(state),
        before: null,
        after: { text: wellFormed(request.text), ticked: request.ticked, rank },
      },
    ];
  });

const editTodo = (
  state: State,
  request: Extract<TaskRequest, { _tag: "EditTodo" }>,
): Decision =>
  Result.gen(function* () {
    const todo = yield* todoOf(state, request.id);
    const before = todoFieldsOf(todo);
    const after = {
      text: request.text === undefined ? todo.text : wellFormed(request.text),
      ticked: request.ticked ?? todo.ticked,
      rank:
        request.place === undefined
          ? todo.rank
          : yield* movedRank(
              todosOf(state, todo.of),
              ({ id }) => id,
              todo,
              request.place,
            ),
    };
    if (sameTodo(before, after)) return [];
    return [{ what: "todo", of: todo.of, todo: todo.id, before, after }];
  });

const attachLink = (
  state: State,
  request: Extract<TaskRequest, { _tag: "AttachLink" }>,
): Decision =>
  Result.gen(function* () {
    yield* itemOf(state, request.of);
    return [
      {
        what: "link",
        of: request.of,
        link: nextId(state),
        before: null,
        after: {
          url: wellFormed(request.url),
          label: wellFormed(request.label),
        },
      },
    ];
  });

const editLink = (
  state: State,
  request: Extract<TaskRequest, { _tag: "EditLink" }>,
): Decision =>
  Result.gen(function* () {
    const link = yield* linkOf(state, request.id);
    const before = linkFieldsOf(link);
    const after = {
      url: request.url === undefined ? link.url : wellFormed(request.url),
      label:
        request.label === undefined ? link.label : wellFormed(request.label),
    };
    if (after.url === before.url && after.label === before.label) return [];
    return [{ what: "link", of: link.of, link: link.id, before, after }];
  });

const file = (
  state: State,
  request: Extract<TaskRequest, { _tag: "File" }>,
): Decision =>
  Result.gen(function* () {
    yield* itemOf(state, request.under);
    const filed = state.filings.get(request.session);
    if (filed === request.under) return [];
    if (filed !== undefined && !request.move) {
      return yield* Result.fail(
        new SessionFiledElsewhere({ session: request.session, under: filed }),
      );
    }
    return [
      {
        what: "filing",
        of: request.under,
        filing: request.session,
        before: filed ?? null,
        after: request.under,
      },
    ];
  });

const unfile = (state: State, session: string): Decision => {
  const filed = state.filings.get(session);
  if (filed === undefined) return Result.fail(new NoSuchFiling({ session }));
  return Result.succeed([
    { what: "filing", of: filed, filing: session, before: filed, after: null },
  ]);
};

/**
 * The edits one request makes of the state, or why it is refused; a refused
 * request makes none, and a request that changes nothing makes none.
 */
export const decide = (
  state: State,
  request: TaskRequest,
  author: Author,
): Decision => {
  switch (request._tag) {
    case "Make":
      return make(state, request);
    case "Edit":
      return edit(state, request);
    case "Remove":
      return remove(state, request.number, author);
    case "AddTodo":
      return addTodo(state, request);
    case "EditTodo":
      return editTodo(state, request);
    case "RemoveTodo":
      return Result.map(todoOf(state, request.id), (todo) => [
        {
          what: "todo" as const,
          of: todo.of,
          todo: todo.id,
          before: todoFieldsOf(todo),
          after: null,
        },
      ]);
    case "AttachLink":
      return attachLink(state, request);
    case "EditLink":
      return editLink(state, request);
    case "RemoveLink":
      return Result.map(linkOf(state, request.id), (link) => [
        {
          what: "link" as const,
          of: link.of,
          link: link.id,
          before: linkFieldsOf(link),
          after: null,
        },
      ]);
    case "File":
      return file(state, request);
    case "Unfile":
      return unfile(state, request.session);
  }
};
