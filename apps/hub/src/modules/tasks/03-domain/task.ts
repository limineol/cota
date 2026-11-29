import { Schema } from "effect";
import { isCharactersBetween } from "#shared/03-domain/text.ts";

/** The tasks spec's limits, in characters (code points). */
export const limits = {
  longestTitle: 200,
  longestNotes: 20_000,
  longestTodo: 500,
  longestUrl: 2_000,
  longestLabel: 200,
  longestSession: 255,
} as const;

/** A task's or subtask's number, from one sequence for both, never given twice. */
export const TaskNumber = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

export const Status = Schema.Literals([
  "todo",
  "in-progress",
  "done",
  "dropped",
]);
export type Status = typeof Status.Type;

export const Title = Schema.Trim.check(
  isCharactersBetween(1, limits.longestTitle),
);

export const Notes = Schema.String.check(
  isCharactersBetween(0, limits.longestNotes),
);

export const TodoText = Schema.Trim.check(
  isCharactersBetween(1, limits.longestTodo),
);

export const Label = Schema.Trim.check(
  isCharactersBetween(0, limits.longestLabel),
);

const isWebAddress = (text: string): boolean => {
  if (!URL.canParse(text)) return false;
  const { protocol } = new URL(text);
  return protocol === "http:" || protocol === "https:";
};

/** An absolute `http` or `https` URL of at most 2,000 characters. */
export const Url = Schema.String.check(
  isCharactersBetween(1, limits.longestUrl),
  Schema.makeFilter(isWebAddress, {
    expected: "an absolute http or https URL",
  }),
);

/** A session id as the request log has it. */
export const SessionId = Schema.String.check(
  isCharactersBetween(1, limits.longestSession),
);

/** What a task and a subtask both are; a subtask names its `task`, a task `null`. */
export const Fields = Schema.Struct({
  task: Schema.NullOr(TaskNumber),
  title: Schema.String,
  notes: Schema.String,
  status: Status,
  rank: Schema.String,
});
export type Fields = typeof Fields.Type;

export interface Item extends Fields {
  readonly number: number;
}

export const TodoFields = Schema.Struct({
  text: Schema.String,
  ticked: Schema.Boolean,
  rank: Schema.String,
});
export type TodoFields = typeof TodoFields.Type;

export interface Todo extends TodoFields {
  readonly id: string;
  readonly of: number;
}

export const LinkFields = Schema.Struct({
  url: Schema.String,
  label: Schema.String,
});
export type LinkFields = typeof LinkFields.Type;

export interface Link extends LinkFields {
  readonly id: string;
  readonly of: number;
}

/** Who made a change: the owner, or a hub key by its name, never one text compared with another. */
export type Author =
  | { readonly _tag: "Owner" }
  | { readonly _tag: "HubKey"; readonly name: string };

export const owner: Author = { _tag: "Owner" };

export const hubKey = (name: string): Author => ({ _tag: "HubKey", name });

export const sameAuthor = (one: Author, other: Author): boolean =>
  one._tag === "Owner"
    ? other._tag === "Owner"
    : other._tag === "HubKey" && other.name === one.name;

/** A text as it is kept: each lone surrogate made U+FFFD. */
export const wellFormed = (text: string): string => text.toWellFormed();

export class NoSuchTask extends Schema.TaggedError<
  NoSuchTask,
  { readonly brand: unique symbol }
>()("NoSuchTask", { number: Schema.Int }) {}

export class NoSuchTodo extends Schema.TaggedError<
  NoSuchTodo,
  { readonly brand: unique symbol }
>()("NoSuchTodo", { id: Schema.String }) {}

export class NoSuchLink extends Schema.TaggedError<
  NoSuchLink,
  { readonly brand: unique symbol }
>()("NoSuchLink", { id: Schema.String }) {}

export class NoSuchFiling extends Schema.TaggedError<
  NoSuchFiling,
  { readonly brand: unique symbol }
>()("NoSuchFiling", { session: Schema.String }) {}

/** The session is filed under another task or subtask, and the change did not say `move` (TK4). */
export class SessionFiledElsewhere extends Schema.TaggedError<
  SessionFiledElsewhere,
  { readonly brand: unique symbol }
>()("SessionFiledElsewhere", {
  session: Schema.String,
  under: Schema.Int,
}) {}

/** The task a subtask was to be made under is a subtask itself (TK2). */
export class SubtaskOfSubtask extends Schema.TaggedError<
  SubtaskOfSubtask,
  { readonly brand: unique symbol }
>()("SubtaskOfSubtask", { task: Schema.Int }) {}

/** What a place names to come after is not another of the same list. */
export class NotASibling extends Schema.TaggedError<
  NotASibling,
  { readonly brand: unique symbol }
>()("NotASibling", { sibling: Schema.String }) {}

/** Removing a task or subtask is the owner's alone; a hub key drops it instead (TK6). */
export class OwnersAlone extends Schema.TaggedError<
  OwnersAlone,
  { readonly brand: unique symbol }
>()("OwnersAlone", { number: Schema.Int }) {}

export type Refusal =
  | NoSuchTask
  | NoSuchTodo
  | NoSuchLink
  | NoSuchFiling
  | SessionFiledElsewhere
  | SubtaskOfSubtask
  | NotASibling
  | OwnersAlone;
