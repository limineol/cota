import type { DateTime } from "effect";
import { Schema } from "effect";
import {
  type Author,
  Fields,
  type Item,
  type Link,
  LinkFields,
  Status,
  type Todo,
  TodoFields,
} from "./task.ts";

/**
 * What one change does to one task or subtask (`of`): `what` names the
 * field, the todo, the link or the filing, and `before` and `after` are its
 * value either side, `null` where it did not exist.
 */
export const Edit = Schema.Union([
  Schema.Struct({
    what: Schema.Literal("task"),
    of: Schema.Int,
    before: Schema.NullOr(Fields),
    after: Schema.NullOr(Fields),
  }),
  Schema.Struct({
    what: Schema.Literals(["title", "notes", "rank"]),
    of: Schema.Int,
    before: Schema.String,
    after: Schema.String,
  }),
  Schema.Struct({
    what: Schema.Literal("status"),
    of: Schema.Int,
    before: Status,
    after: Status,
  }),
  Schema.Struct({
    what: Schema.Literal("todo"),
    of: Schema.Int,
    todo: Schema.String,
    before: Schema.NullOr(TodoFields),
    after: Schema.NullOr(TodoFields),
  }),
  Schema.Struct({
    what: Schema.Literal("link"),
    of: Schema.Int,
    link: Schema.String,
    before: Schema.NullOr(LinkFields),
    after: Schema.NullOr(LinkFields),
  }),
  Schema.Struct({
    what: Schema.Literal("filing"),
    of: Schema.Int,
    filing: Schema.String,
    before: Schema.NullOr(Schema.Int),
    after: Schema.NullOr(Schema.Int),
  }),
]);
export type Edit = typeof Edit.Type;

/** Who made a change, when, from which machine, and in which session its maker says. */
export interface Stamp {
  readonly at: DateTime.Utc;
  readonly by: Author;
  readonly machine: string | null;
  readonly session: string | null;
}

export type Change = Edit & Stamp & { readonly id: number };

/** Every task and subtask that is not removed, their todos, links and filings. */
export interface State {
  readonly items: ReadonlyMap<number, Item>;
  readonly todos: ReadonlyMap<string, Todo>;
  readonly links: ReadonlyMap<string, Link>;
  /** Each filed session, and the number it is filed under. */
  readonly filings: ReadonlyMap<string, number>;
  /** The highest number ever given, removed ones included. */
  readonly lastNumber: number;
  /** The id of the latest change. */
  readonly lastChange: number;
}

export const empty: State = {
  items: new Map(),
  todos: new Map(),
  links: new Map(),
  filings: new Map(),
  lastNumber: 0,
  lastChange: 0,
};

/** The edits as changes, numbered on from the state's latest change, all with one stamp. */
export const stamped = (
  state: State,
  edits: ReadonlyArray<Edit>,
  stamp: Stamp,
): ReadonlyArray<Change> =>
  edits.map((edit, index) => ({
    ...edit,
    ...stamp,
    id: state.lastChange + 1 + index,
  }));

const putOrDelete = <K, V>(map: Map<K, V>, key: K, value: V | null) => {
  if (value === null) map.delete(key);
  else map.set(key, value);
};

/** The state that applying the changes, in order, to `state` gives. */
export const applied = (
  state: State,
  changes: ReadonlyArray<Change>,
): State => {
  const items = new Map(state.items);
  const todos = new Map(state.todos);
  const links = new Map(state.links);
  const filings = new Map(state.filings);
  let { lastNumber, lastChange } = state;
  for (const change of changes) {
    lastChange = change.id;
    lastNumber = Math.max(lastNumber, change.of);
    const item = items.get(change.of);
    switch (change.what) {
      case "task":
        putOrDelete(
          items,
          change.of,
          change.after === null ? null : { ...change.after, number: change.of },
        );
        break;
      case "title":
      case "notes":
      case "rank":
        if (item !== undefined) {
          items.set(change.of, { ...item, [change.what]: change.after });
        }
        break;
      case "status":
        if (item !== undefined) {
          items.set(change.of, { ...item, status: change.after });
        }
        break;
      case "todo":
        putOrDelete(
          todos,
          change.todo,
          change.after === null
            ? null
            : { ...change.after, id: change.todo, of: change.of },
        );
        break;
      case "link":
        putOrDelete(
          links,
          change.link,
          change.after === null
            ? null
            : { ...change.after, id: change.link, of: change.of },
        );
        break;
      case "filing":
        putOrDelete(filings, change.filing, change.after);
        break;
    }
  }
  return { items, todos, links, filings, lastNumber, lastChange };
};

/** The state every change, applied in order of id to nothing, adds up to (TK3). */
export const replayed = (changes: ReadonlyArray<Change>): State =>
  applied(
    empty,
    [...changes].sort((one, other) => one.id - other.id),
  );
