import { ActivityBadge, ActivityCount } from "@cota/ui/components/activity";
import {
  Check,
  GitPullRequest,
  Link as LinkIcon,
} from "@cota/ui/components/icons";
import { type Logo, ProviderLogo } from "@cota/ui/components/provider-logo";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  LinkChip,
  ReadyFlag,
  TaskNumber,
  TaskRow,
  TaskRowLine,
  TaskRowNote,
  TaskTitle,
} from "@cota/ui/components/task-list";
import { TaskStatus } from "@cota/ui/components/task-status";
import { TodoMeter } from "@cota/ui/components/todo-meter";
import { Link } from "@tanstack/solid-router";
import { For, Show } from "solid-js";
import {
  activities,
  type Progress,
  type Status,
  type Tally,
} from "#shared/domain/board.ts";
import { ago } from "#shared/domain/quantities.ts";
import { Name } from "#shared/names.tsx";
import { counted, millis, stretch, when } from "#shared/words.ts";
import type { BoardSession, BoardSubtask } from "./queries.ts";
import { activityCounted, activityWord, statusWord } from "./words.ts";

const longest = 160;

export const readyWord = "Ready to set done";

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

/** A task's todos and its subtasks' together, for its meter. */
const allTodos = (tally: Tally): Progress => ({
  ticked: tally.todos.ticked + tally.subtaskTodos.ticked,
  all: tally.todos.all + tally.subtaskTodos.all,
});

/** The first start and the last end of some sessions' requests, or nothing when they have none. */
export const datesOf = (sessions: ReadonlyArray<BoardSession>) =>
  sessions.length === 0
    ? null
    : {
        start: Math.min(...sessions.map(({ startedAt }) => millis(startedAt))),
        end: Math.max(...sessions.map(({ endedAt }) => millis(endedAt))),
      };

/** A task's status as its mark, named in words for assistive technology. */
export function StatusMark(props: { readonly status: Status }) {
  return <TaskStatus status={props.status} label={statusWord[props.status]} />;
}

/** A status's mark beside its word, which names it. */
export function StatusBeside(props: { readonly status: Status }) {
  return <TaskStatus status={props.status} />;
}

const pullRequest = /\/pull\/\d+/;

/** What a task links to, as chips: a pull request with its mark, anything else with a link's. */
export function LinkChips(props: { readonly links: BoardSubtask["links"] }) {
  return (
    <For each={props.links} keyed={(link) => link.id}>
      {(link) => (
        <LinkChip
          href={link().url}
          target="_blank"
          rel="noreferrer"
          title={link().url}
          icon={
            pullRequest.test(link().url) ? <GitPullRequest /> : <LinkIcon />
          }
        >
          {link().label !== "" ? link().label : link().shown}
        </LinkChip>
      )}
    </For>
  );
}

/** A tally's sessions as a dot and a number for each activity, those waiting on the owner first. */
export function ActivityCounts(props: {
  readonly sessions: Tally["sessions"];
}) {
  return (
    <span class="flex items-center gap-3">
      <For each={activities.filter((activity) => props.sessions[activity] > 0)}>
        {(activity) => (
          <ActivityCount
            activity={activity}
            count={props.sessions[activity]}
            label={`${counted(props.sessions[activity])} ${activityCounted[activity]}`}
          />
        )}
      </For>
    </span>
  );
}

function LastRequest(props: {
  readonly dates: { readonly start: number; readonly end: number } | null;
  readonly now: number;
}) {
  return (
    <span class="w-16 text-right whitespace-nowrap">
      <Show when={props.dates} fallback={<span class="text-text-3">—</span>}>
        {(dates) => (
          <span title={stretch(dates().start, dates().end, props.now)}>
            {ago(props.now - dates().end)}
          </span>
        )}
      </Show>
    </span>
  );
}

/** One task or subtask on the board: its mark, number, title and links, then its sessions, todos and last request. */
export function TaskItemRow(props: {
  readonly item: BoardSubtask;
  readonly subtask: boolean;
  readonly tally: Tally;
  readonly sessions: ReadonlyArray<BoardSession>;
  readonly now: number;
  /** Whether the board offers to set it done. */
  readonly ready?: boolean;
}) {
  const todos = () => todosText(props.tally);
  const meter = () => allTodos(props.tally);
  const dates = () => datesOf(props.sessions);
  const summary = () =>
    [
      statusWord[props.item.status],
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
    <TaskRow
      under={props.subtask}
      aside={
        <>
          <ActivityCounts sessions={props.tally.sessions} />
          <span class="flex w-28 justify-end" title={todos() ?? undefined}>
            <Show
              when={meter().all > 0}
              fallback={<span class="text-text-3">No todos</span>}
            >
              <TodoMeter
                ticked={meter().ticked}
                all={meter().all}
                label="Todos ticked"
              />
            </Show>
          </span>
          <LastRequest dates={dates()} now={props.now} />
        </>
      }
    >
      <TaskRowLine>
        <StatusMark status={props.item.status} />
        <TaskNumber>#{props.item.number}</TaskNumber>
        <TaskTitle
          quiet={props.item.status === "dropped"}
          render={(rendered) => (
            <Link
              {...rendered}
              to="/board/$task"
              params={{ task: String(props.item.number) }}
            />
          )}
        >
          {props.item.title}
        </TaskTitle>
        <Show when={props.ready}>
          <ReadyFlag>
            <Check aria-hidden="true" class="size-3" />
            {readyWord}
          </ReadyFlag>
        </Show>
        <span class="hidden min-w-0 items-center gap-1.5 @3xl/panel:flex">
          <LinkChips links={props.item.links} />
        </span>
      </TaskRowLine>
      <TaskRowNote class="@2xl/panel:hidden">{summary()}</TaskRowNote>
    </TaskRow>
  );
}

const clientLogos: ReadonlyMap<string, Logo> = new Map([
  ["claude-code", "claude"],
  ["codex", "openai"],
  ["opencode", "opencode"],
]);

const dot = () => (
  <span aria-hidden="true" class="text-border-strong">
    ·
  </span>
);

/** Where a session ran: its first client with its logo, machine and project. */
function Where(props: { readonly session: BoardSession }) {
  return (
    <>
      <Show when={props.session.clients[0]}>
        {(client) => (
          <span class="flex items-center gap-1.5">
            <Show when={clientLogos.get(client())}>
              {(logo) => (
                <span class="flex size-3.5 shrink-0 text-text-2">
                  <ProviderLogo logo={logo()} />
                </span>
              )}
            </Show>
            <Name kind="client" value={client()} />
          </span>
        )}
      </Show>
      <Show when={props.session.machines[0]}>
        {(machine) => (
          <>
            {dot()}
            <Name kind="machine" value={machine()} />
          </>
        )}
      </Show>
      <Show when={props.session.projects[0]}>
        {(project) => (
          <>
            {dot()}
            <span class="font-mono text-xs">
              <Name kind="project" value={project()} />
            </span>
          </>
        )}
      </Show>
    </>
  );
}

/** A session's row, under its task or in a list of its own: its title, where it ran, what it is doing and when it last asked. */
export function SessionRow(props: {
  readonly session: BoardSession;
  readonly under: boolean;
  readonly now: number;
}) {
  const ended = () => millis(props.session.endedAt);
  const badge = () => (
    <ActivityBadge activity={props.session.activity}>
      {activityWord[props.session.activity]}
    </ActivityBadge>
  );
  const time = () => (
    <span
      class="w-16 text-right whitespace-nowrap"
      title={when(ended(), props.now)}
    >
      {ago(props.now - ended())}
    </span>
  );
  return (
    <TaskRow
      under={props.under}
      aside={
        <>
          {badge()}
          {time()}
        </>
      }
    >
      <TaskRowLine>
        <TaskTitle
          render={(rendered) => (
            <Link
              {...rendered}
              to="/sessions/$session"
              params={{ session: props.session.id }}
            />
          )}
        >
          {sessionHeading(props.session)}
        </TaskTitle>
      </TaskRowLine>
      <TaskRowNote>
        <span class="flex min-w-0 flex-wrap items-center gap-x-1.5">
          <Where session={props.session} />
        </span>
        <span class="flex items-center gap-2 @2xl/panel:hidden">
          {badge()}
          <span>{ago(props.now - ended())}</span>
        </span>
      </TaskRowNote>
    </TaskRow>
  );
}

/** A row held while the board loads, shaped like a task's. */
export function TaskSkeleton() {
  return (
    <TaskRow
      aria-hidden="true"
      aside={
        <>
          <Skeleton class="w-16" />
          <Skeleton class="w-20" />
          <Skeleton class="w-12" />
        </>
      }
    >
      <TaskRowLine>
        <Skeleton class="size-3.5" />
        <Skeleton class="h-3.5 w-3/5" />
      </TaskRowLine>
    </TaskRow>
  );
}
