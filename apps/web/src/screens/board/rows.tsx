import { CornerDownRight } from "@cota/ui/components/icons";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  TableCell,
  TableHead,
  TableHeader,
  TableLabel,
  TableRow,
  TableSecondary,
} from "@cota/ui/components/table";
import { Link } from "@tanstack/solid-router";
import { For, Show } from "solid-js";
import {
  type Activity,
  activities,
  isWaiting,
  type Progress,
  type Tally,
} from "#shared/domain/board.ts";
import { ago } from "#shared/domain/quantities.ts";
import { Name } from "#shared/names.tsx";
import { counted, millis, stretch, when } from "#shared/words.ts";
import type { BoardSession, BoardSubtask } from "./queries.ts";
import { activityCounted, activityWord, statusWord } from "./words.ts";

const longest = 160;

const readyWord = "Ready to set done";

/** A session's title, the first line of its first prompt without one, or that it has neither. */
export const sessionHeading = (session: BoardSession) => {
  if (session.title !== null) return session.title;
  const line = session.firstPrompt
    ?.split("\n")
    .find((each) => each.trim() !== "");
  if (line === undefined) return "Untitled session";
  const trimmed = line.trim();
  return trimmed.length > longest
    ? `${trimmed.slice(0, longest - 1)}…`
    : trimmed;
};

const progressText = (progress: Progress) =>
  progress.all === 0
    ? null
    : `${counted(progress.ticked)} of ${counted(progress.all)}`;

/** A tally's sessions in words, those waiting on the owner first: `1 asked you, 2 working`. */
export const sessionsText = (sessions: Tally["sessions"]) => {
  const counts = activities
    .filter((activity) => sessions[activity] > 0)
    .map(
      (activity) =>
        `${counted(sessions[activity])} ${activityCounted[activity]}`,
    );
  return counts.length === 0 ? "No sessions" : counts.join(", ");
};

/** The todos of a task, and its subtasks' apart: `2 of 3 · 1 of 4 in subtasks`. */
export const todosText = (tally: Tally) => {
  const own = progressText(tally.todos);
  const theirs = progressText(tally.subtaskTodos);
  if (own === null && theirs === null) return null;
  if (theirs === null) return own;
  return own === null
    ? `${theirs} in subtasks`
    : `${own} · ${theirs} in subtasks`;
};

/** The first start and the last end of some sessions' requests, or nothing when they have none. */
export const datesOf = (sessions: ReadonlyArray<BoardSession>) =>
  sessions.length === 0
    ? null
    : {
        start: Math.min(...sessions.map(({ startedAt }) => millis(startedAt))),
        end: Math.max(...sessions.map(({ endedAt }) => millis(endedAt))),
      };

export function TasksHead(props: { readonly first: string }) {
  return (
    <TableHeader from="md">
      <TableRow>
        <TableHead scope="col">{props.first}</TableHead>
        <TableHead scope="col" from="md">
          Status
        </TableHead>
        <TableHead scope="col" numeric from="lg">
          Todos
        </TableHead>
        <TableHead scope="col" from="xl">
          Sessions
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Last request
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** A task's or subtask's number, title, links, and below the panel's middle width what its other columns say. */
function TitleCell(props: {
  readonly item: BoardSubtask;
  readonly subtask: boolean;
  readonly summary: string;
}) {
  return (
    <TableCell class="w-full max-w-0">
      <span
        class={`flex min-w-0 items-center gap-2 ${props.subtask ? "pl-6" : ""}`}
      >
        <Show when={props.subtask}>
          <span class="flex shrink-0 text-text-3">
            <CornerDownRight aria-hidden="true" class="size-3.5" />
          </span>
        </Show>
        <span class="shrink-0 text-text-3 tabular-nums">
          #{props.item.number}
        </span>
        <TableLabel
          render={(rendered) => (
            <Link
              {...rendered}
              to="/board/$task"
              params={{ task: String(props.item.number) }}
            />
          )}
        >
          {props.item.title}
        </TableLabel>
        <For each={props.item.links}>
          {(link) => (
            <span class="hidden shrink-0 text-sm text-text-3 @2xl/panel:inline">
              {link.shown}
            </span>
          )}
        </For>
      </span>
      <TableSecondary
        class={`@2xl/panel:hidden ${props.subtask ? "ml-6" : ""}`}
      >
        {props.summary}
      </TableSecondary>
    </TableCell>
  );
}

function LastRequest(props: {
  readonly dates: { readonly start: number; readonly end: number } | null;
  readonly now: number;
}) {
  return (
    <Show when={props.dates} fallback={<span class="text-text-3">None</span>}>
      {(dates) => (
        <span title={stretch(dates().start, dates().end, props.now)}>
          {ago(props.now - dates().end)}
        </span>
      )}
    </Show>
  );
}

/** One row of the board: a task, or a subtask under its task, with what is counted of it. */
export function TaskRow(props: {
  readonly item: BoardSubtask;
  readonly subtask: boolean;
  readonly tally: Tally;
  readonly sessions: ReadonlyArray<BoardSession>;
  readonly now: number;
  /** Whether the board offers to set it done. */
  readonly ready?: boolean;
}) {
  const todos = () => todosText(props.tally);
  const dates = () => datesOf(props.sessions);
  const summary = () =>
    [
      statusWord[props.item.status],
      props.ready ? readyWord : null,
      todos() === null ? null : `todos ${todos()}`,
      sessionsText(props.tally.sessions),
      ...(() => {
        const shown = dates();
        return shown === null ? [] : [ago(props.now - shown.end)];
      })(),
    ]
      .filter((part) => part !== null)
      .join(" · ");
  return (
    <TableRow>
      <TitleCell
        item={props.item}
        subtask={props.subtask}
        summary={summary()}
      />
      <TableCell from="md" class="whitespace-nowrap">
        {statusWord[props.item.status]}
        <Show when={props.ready}>
          <TableSecondary>{readyWord}</TableSecondary>
        </Show>
      </TableCell>
      <TableCell numeric from="lg">
        {todos() ?? <span class="text-text-3">None</span>}
      </TableCell>
      <TableCell from="xl" class="whitespace-nowrap">
        {sessionsText(props.tally.sessions)}
      </TableCell>
      <TableCell numeric from="md">
        <LastRequest dates={dates()} now={props.now} />
      </TableCell>
    </TableRow>
  );
}

/** Where a session ran: its first client, machine and project. */
function Where(props: { readonly session: BoardSession }) {
  return (
    <>
      <Show when={props.session.clients[0]}>
        {(client) => <Name kind="client" value={client()} />}
      </Show>
      <Show when={props.session.machines[0]}>
        {(machine) => (
          <>
            {" on "}
            <Name kind="machine" value={machine()} />
          </>
        )}
      </Show>
      <Show when={props.session.projects[0]}>
        {(project) => (
          <>
            {" in "}
            <Name kind="project" value={project()} />
          </>
        )}
      </Show>
    </>
  );
}

const activityOf = (session: BoardSession): Activity => session.activity;

/** A session's row under its task, or in a list of its own: what it is doing, its title, where it ran and when it last asked. */
export function SessionRow(props: {
  readonly session: BoardSession;
  readonly under: boolean;
  readonly now: number;
}) {
  const ended = () => millis(props.session.endedAt);
  const waiting = () => isWaiting(activityOf(props.session));
  return (
    <TableRow>
      <TableCell class="w-full max-w-0">
        <span
          class={`flex min-w-0 items-center gap-2 ${props.under ? "pl-6" : ""}`}
        >
          <Show when={props.under}>
            <span class="flex shrink-0 text-text-3">
              <CornerDownRight aria-hidden="true" class="size-3.5" />
            </span>
          </Show>
          <span
            class={`shrink-0 whitespace-nowrap @2xl/panel:hidden ${waiting() ? "font-medium text-text" : ""}`}
          >
            {activityWord[activityOf(props.session)]}
          </span>
          <TableLabel
            render={(rendered) => (
              <Link
                {...rendered}
                to="/sessions/$session"
                params={{ session: props.session.id }}
              />
            )}
          >
            {sessionHeading(props.session)}
          </TableLabel>
        </span>
        <TableSecondary class={props.under ? "ml-6" : undefined}>
          <Where session={props.session} />
        </TableSecondary>
      </TableCell>
      <TableCell from="md" class="whitespace-nowrap">
        <span class={waiting() ? "font-medium text-text" : undefined}>
          {activityWord[activityOf(props.session)]}
        </span>
      </TableCell>
      <TableCell numeric from="md">
        <span title={when(ended(), props.now)}>{ago(props.now - ended())}</span>
      </TableCell>
    </TableRow>
  );
}

export function SessionsHead(props: {
  readonly first: string;
  readonly second: string;
}) {
  return (
    <TableHeader from="md">
      <TableRow>
        <TableHead scope="col">{props.first}</TableHead>
        <TableHead scope="col" from="md">
          {props.second}
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Last request
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** A task's row in the waiting view, over its sessions that wait on the owner. */
export function WaitingTaskRow(props: { readonly task: BoardSubtask }) {
  return (
    <TableRow>
      <TitleCell
        item={props.task}
        subtask={false}
        summary={statusWord[props.task.status]}
      />
      <TableCell from="md" class="whitespace-nowrap">
        {statusWord[props.task.status]}
      </TableCell>
      <TableCell numeric from="md" />
    </TableRow>
  );
}

/** A row held while the board loads, shaped like a task's. */
export function TaskSkeleton() {
  return (
    <TableRow aria-hidden="true">
      <TableCell class="w-full max-w-0">
        <Skeleton class="h-3.5 w-3/5" />
      </TableCell>
      <TableCell from="md">
        <Skeleton class="w-16" />
      </TableCell>
      <TableCell numeric from="lg">
        <Skeleton class="ml-auto w-10" />
      </TableCell>
      <TableCell from="xl">
        <Skeleton class="w-24" />
      </TableCell>
      <TableCell numeric from="md">
        <Skeleton class="ml-auto w-12" />
      </TableCell>
    </TableRow>
  );
}
