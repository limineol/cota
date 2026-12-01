import { ActivityBadge } from "@cota/ui/components/activity";
import { BackLink } from "@cota/ui/components/back-link";
import { Button, buttonVariants } from "@cota/ui/components/button";
import {
  Detail,
  DetailAside,
  DetailMain,
  DetailPanel,
  Properties,
  Property,
} from "@cota/ui/components/detail";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import {
  ArrowUpDown,
  Check,
  CirclePlus,
  FileText,
  Link as LinkIcon,
  ListChecks,
  MessagesSquare,
  Pencil,
  Trash2,
} from "@cota/ui/components/icons";
import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import { Skeleton } from "@cota/ui/components/skeleton";
import { TaskNumber, TaskRows } from "@cota/ui/components/task-list";
import { TaskStatus } from "@cota/ui/components/task-status";
import {
  Timeline,
  TimelineItem,
  TimelineMeta,
} from "@cota/ui/components/timeline";
import { TodoMeter } from "@cota/ui/components/todo-meter";
import type { JSX } from "@solidjs/web";
import { Link, useParams } from "@tanstack/solid-router";
import { createMemo, For, Show } from "solid-js";
import { useApiMutation } from "#shared/api.ts";
import {
  activities,
  isClosed,
  offersDone,
  sessionsOf,
  tallyOf,
} from "#shared/domain/board.ts";
import { ago } from "#shared/domain/quantities.ts";
import { Name } from "#shared/names.tsx";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem, problemOf } from "#shared/problem.tsx";
import { counted, millis, plural, stretch, when } from "#shared/words.ts";
import {
  type BoardAnswer,
  type BoardSession,
  type BoardTask,
  boardKey,
  historyShown,
  type TaskChange,
  useBoard,
  useHistory,
} from "./queries.ts";
import {
  datesOf,
  LinkChips,
  SessionRow,
  StatusBeside,
  StatusMark,
  TaskItemRow,
} from "./rows.tsx";
import { activityCounted, didOf, statusWord } from "./words.ts";

/** A task or subtask found on the board, with the task it is under when it is a subtask. */
interface Found {
  readonly item: BoardTask;
  readonly parent: BoardTask | null;
}

const find = (answer: BoardAnswer, number: number): Found | null => {
  for (const task of answer.tasks) {
    if (task.number === number) return { item: task, parent: null };
    const subtask = task.subtasks.find((each) => each.number === number);
    if (subtask !== undefined) {
      return { item: { ...subtask, subtasks: [] }, parent: task };
    }
  }
  return null;
};

const numberOf = (given: string) => {
  const number = Number(given);
  return Number.isSafeInteger(number) && number >= 1 && String(number) === given
    ? number
    : null;
};

export function Task() {
  return (
    <NowProvider>
      <TaskPage />
    </NowProvider>
  );
}

function Back() {
  return (
    <BackLink render={(rendered) => <Link {...rendered} to="/board" />}>
      Board
    </BackLink>
  );
}

function TaskPage() {
  const params = useParams({ from: "/board/$task" });
  const number = () => numberOf(params().task);
  const board = useBoard();
  const shown = createMemo(() => {
    const answer = board.data;
    const asked = number();
    if (answer === undefined || asked === null) return undefined;
    const found = find(answer, asked);
    return found === null ? null : { answer, found };
  });
  const missing = () => number() === null || shown() === null;

  return (
    <Show when={!missing()} fallback={<Missing />}>
      <Page class="@container">
        <Back />
        <Show when={board.isError && board.data === undefined}>
          <Problem
            title="The hub could not read this task."
            error={board.error}
            onRetry={() => board.refetch()}
          />
        </Show>
        <Show when={shown()} fallback={board.isError ? null : <Loading />}>
          {(both) => <Shown found={both().found} answer={both().answer} />}
        </Show>
      </Page>
    </Show>
  );
}

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="The task is loading">
      <Skeleton class="mb-3 h-8 w-2/3" />
      <Skeleton class="mb-8 w-1/3" />
      <Detail>
        <DetailMain>
          <Skeleton class="h-24 w-full" />
          <Skeleton class="h-48 w-full" />
        </DetailMain>
        <DetailAside>
          <Skeleton class="h-56 w-full" />
        </DetailAside>
      </Detail>
    </div>
  );
}

function Missing() {
  return (
    <Page class="@container">
      <Back />
      <Empty class="my-12">
        <EmptyTitle>There is no such task.</EmptyTitle>
        <EmptyDescription>
          No task or subtask on the board has this number. It may have been
          removed by the owner, or mistyped.
        </EmptyDescription>
        <Link
          to="/board"
          data-slot="button"
          class={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Back to the board
        </Link>
      </Empty>
    </Page>
  );
}

function Shown(props: { readonly found: Found; readonly answer: BoardAnswer }) {
  const now = useNow();
  const item = () => props.found.item;
  const byId = createMemo(
    () =>
      new Map<string, BoardSession>(
        props.answer.sessions.map((session) => [session.id, session]),
      ),
  );
  const activityOf = (id: string) => byId().get(id)?.activity;
  const sessionsIn = (ids: ReadonlyArray<string>) =>
    ids.flatMap((id) => {
      const session = byId().get(id);
      return session === undefined ? [] : [session];
    });
  const sessions = () => sessionsIn(sessionsOf(item()));
  const filed = () => new Set(sessionsOf(item())).size;
  const unread = () => filed() - sessions().length;
  const dates = () => datesOf(sessions());
  const tally = () => tallyOf(item(), activityOf);
  const todos = () => ({
    ticked: item().todos.filter(({ ticked }) => ticked).length,
    all: item().todos.length,
  });
  const allTodos = () => ({
    ticked: tally().todos.ticked + tally().subtaskTodos.ticked,
    all: tally().todos.all + tally().subtaskTodos.all,
  });
  const subtasksClosed = () =>
    item().subtasks.filter((subtask) => isClosed(subtask.status)).length;
  const hasSubtasks = () =>
    props.found.parent === null && item().subtasks.length > 0;
  const busy = () =>
    activities.filter((activity) => tally().sessions[activity] > 0);

  const setDone = useApiMutation(
    (number: number) => (client) =>
      client.tasks.edit({
        params: { number },
        headers: {},
        payload: { status: "done" },
      }),
    async (_, queries) => queries.invalidateQueries({ queryKey: boardKey }),
  );

  const description = () =>
    [
      `#${item().number}`,
      statusWord[item().status],
      ...(() => {
        const shown = dates();
        return shown === null
          ? []
          : [`worked on ${stretch(shown.start, shown.end, now())}`];
      })(),
    ].join(" · ");

  const sessionsCount = () =>
    (hasSubtasks()
      ? `${counted(filed())}, its own and its subtasks'`
      : counted(filed())) +
    (unread() > 0
      ? `; ${plural(unread(), "session")} with no request in the log`
      : "");

  return (
    <>
      <PageHeader>
        <div class="min-w-0">
          <Show when={props.found.parent}>
            {(parent) => (
              <p class="mb-1.5 flex items-center gap-1.5 text-sm text-text-3">
                A subtask of
                <StatusMark status={parent().status} />
                <Link
                  to="/board/$task"
                  params={{ task: String(parent().number) }}
                  class="text-text-2 underline decoration-text-3 underline-offset-3 hover:text-text"
                >
                  #{parent().number} {parent().title}
                </Link>
              </p>
            )}
          </Show>
          <div class="flex items-center gap-3">
            <TaskStatus
              status={item().status}
              label={statusWord[item().status]}
              size="lg"
            />
            <PageTitle>{item().title}</PageTitle>
          </div>
          <PageDescription>{description()}</PageDescription>
        </div>
      </PageHeader>

      <Detail>
        <DetailAside>
          <Show when={offersDone(item())}>
            <div class="flex flex-col gap-1.5">
              <Button
                disabled={setDone.isPending}
                onClick={() => setDone.mutate(item().number)}
              >
                <Check aria-hidden="true" /> Set done
              </Button>
              <span class="text-xs text-text-3">
                {setDone.isError
                  ? problemOf(setDone.error)
                  : "Every todo is ticked and every subtask closed."}
              </span>
            </div>
          </Show>
          <DetailPanel heading="Properties" headingId="properties">
            <Properties>
              <Property name="Status">
                <StatusBeside status={item().status} />
                {statusWord[item().status]}
              </Property>
              <Property name="Todos">
                <Show
                  when={allTodos().all > 0}
                  fallback={<span class="text-text-3">None</span>}
                >
                  <TodoMeter
                    ticked={allTodos().ticked}
                    all={allTodos().all}
                    label="Todos ticked, with its subtasks'"
                  />
                </Show>
              </Property>
              <Show when={hasSubtasks()}>
                <Property name="Subtasks">
                  {counted(subtasksClosed())} of{" "}
                  {counted(item().subtasks.length)} closed
                </Property>
              </Show>
              <Property name="Sessions">
                <Show
                  when={busy().length > 0}
                  fallback={<span class="text-text-3">None</span>}
                >
                  <For each={busy()}>
                    {(activity) => (
                      <ActivityBadge activity={activity}>
                        {counted(tally().sessions[activity])}{" "}
                        {activityCounted[activity]}
                      </ActivityBadge>
                    )}
                  </For>
                </Show>
              </Property>
              <Property name="Last request">
                <Show
                  when={dates()}
                  fallback={<span class="text-text-3">None</span>}
                >
                  {(shown) => (
                    <span title={when(shown().end, now())}>
                      {ago(now() - shown().end)}
                    </span>
                  )}
                </Show>
              </Property>
              <Property name="Worked on">
                <Show
                  when={dates()}
                  fallback={<span class="text-text-3">Not yet</span>}
                >
                  {(shown) => stretch(shown().start, shown().end, now())}
                </Show>
              </Property>
              <Show when={props.found.parent}>
                {(parent) => (
                  <Property name="Under">
                    <Link
                      to="/board/$task"
                      params={{ task: String(parent().number) }}
                      class="min-w-0 truncate underline decoration-text-3 underline-offset-3 hover:decoration-text"
                    >
                      #{parent().number} {parent().title}
                    </Link>
                  </Property>
                )}
              </Show>
              <Property name="Links">
                <Show
                  when={item().links.length > 0}
                  fallback={<span class="text-text-3">None</span>}
                >
                  <LinkChips links={item().links} />
                </Show>
              </Property>
            </Properties>
          </DetailPanel>
        </DetailAside>

        <DetailMain>
          <DetailPanel heading="Notes" headingId="notes">
            <Show
              when={item().notes !== "" ? item().notes : undefined}
              fallback={<p class="text-sm text-text-3">No notes.</p>}
            >
              {(notes) => (
                <p class="max-w-prose text-lg whitespace-pre-wrap text-text">
                  {notes()}
                </p>
              )}
            </Show>
          </DetailPanel>

          <DetailPanel
            heading="Todos"
            headingId="todos"
            count={
              item().todos.length === 0
                ? "None"
                : `${counted(todos().ticked)} of ${counted(todos().all)} ticked`
            }
            end={
              <Show when={todos().all > 0}>
                <TodoMeter
                  ticked={todos().ticked}
                  all={todos().all}
                  label="Todos ticked"
                  size="md"
                />
              </Show>
            }
          >
            <Show
              when={item().todos.length > 0}
              fallback={<p class="text-sm text-text-3">No todos.</p>}
            >
              <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <For each={item().todos} keyed={(todo) => todo.id}>
                  {(todo) => (
                    <li class="flex items-start gap-2.5 text-base">
                      <span
                        class={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-control border ${todo().ticked ? "border-done bg-done text-surface" : "border-border-strong bg-surface"}`}
                      >
                        <Show when={todo().ticked}>
                          <Check aria-hidden="true" class="size-3" />
                        </Show>
                      </span>
                      <span
                        class={
                          todo().ticked
                            ? "text-text-3 line-through decoration-text-3"
                            : "text-text"
                        }
                      >
                        <span class="sr-only">
                          {todo().ticked ? "Ticked: " : "Not ticked: "}
                        </span>
                        {todo().text}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </DetailPanel>

          <Show when={hasSubtasks()}>
            <DetailPanel
              heading="Subtasks"
              headingId="subtasks"
              count={`${counted(subtasksClosed())} of ${counted(item().subtasks.length)} closed`}
              flush
            >
              <TaskRows aria-labelledby="subtasks">
                <For each={item().subtasks} keyed={(subtask) => subtask.number}>
                  {(subtask) => (
                    <TaskItemRow
                      item={subtask()}
                      subtask={false}
                      tally={tallyOf(
                        { ...subtask(), subtasks: [] },
                        activityOf,
                      )}
                      sessions={sessionsIn(subtask().sessions)}
                      now={now()}
                    />
                  )}
                </For>
              </TaskRows>
            </DetailPanel>
          </Show>

          <DetailPanel
            heading="Sessions"
            headingId="sessions"
            count={sessionsCount()}
            flush={sessions().length > 0}
          >
            <Show
              when={sessions().length > 0}
              fallback={
                <p class="text-sm text-text-3">No session is filed here.</p>
              }
            >
              <TaskRows aria-labelledby="sessions">
                <For each={sessions()} keyed={(session) => session.id}>
                  {(session) => (
                    <SessionRow session={session()} under={false} now={now()} />
                  )}
                </For>
              </TaskRows>
            </Show>
          </DetailPanel>

          <History task={item().number} now={now()} />
        </DetailMain>
      </Detail>
    </>
  );
}

/** The session a filing change files or takes off. */
const filedOf = (change: TaskChange) =>
  change.what === "filing" ? change.filing : null;

const iconOf = (change: TaskChange): JSX.Element => {
  switch (change.what) {
    case "task":
      return change.after === null ? <Trash2 /> : <CirclePlus />;
    case "title":
      return <Pencil />;
    case "notes":
      return <FileText />;
    case "rank":
      return <ArrowUpDown />;
    case "status":
      return <StatusMark status={change.after} />;
    case "todo":
      return change.after?.ticked === true &&
        change.before?.ticked === false ? (
        <Check />
      ) : (
        <ListChecks />
      );
    case "link":
      return <LinkIcon />;
    case "filing":
      return <MessagesSquare />;
  }
};

function Who(props: { readonly change: TaskChange }) {
  return (
    <span class="font-medium text-text">
      {props.change.by.kind === "owner" ? "You" : props.change.by.name}
    </span>
  );
}

const metaLink =
  "underline decoration-text-3 underline-offset-3 hover:text-text";

function History(props: { readonly task: number; readonly now: number }) {
  const history = useHistory(() => props.task);
  return (
    <DetailPanel
      heading="History"
      headingId="history"
      count="Every change to it and its subtasks, newest first"
    >
      <Show when={history.isError}>
        <Problem
          title="The hub could not read the history."
          error={history.error}
          onRetry={() => history.refetch()}
        />
      </Show>
      <Show
        when={history.data}
        fallback={
          history.isError ? null : (
            <div aria-hidden="true" class="flex flex-col gap-3">
              <Skeleton class="w-2/3" />
              <Skeleton class="w-1/2" />
              <Skeleton class="w-3/5" />
            </div>
          )
        }
      >
        {(answer) => (
          <>
            <Timeline aria-label="Changes">
              <For each={answer().changes} keyed={(change) => change.id}>
                {(change) => (
                  <TimelineItem icon={iconOf(change())}>
                    <p class="m-0">
                      <Show when={change().of !== props.task}>
                        <TaskNumber class="mr-1.5">#{change().of}</TaskNumber>
                      </Show>
                      <Who change={change()} /> {didOf(change())}
                    </p>
                    <TimelineMeta>
                      <span title={when(millis(change().at), props.now)}>
                        {ago(props.now - millis(change().at))}
                      </span>
                      <Show when={change().machine}>
                        {(machine) => (
                          <span>
                            · on <Name kind="machine" value={machine()} />
                          </span>
                        )}
                      </Show>
                      <Show when={change().session}>
                        {(session) => (
                          <span>
                            ·{" "}
                            <Link
                              to="/sessions/$session"
                              params={{ session: session() }}
                              class={metaLink}
                            >
                              in its session
                            </Link>
                          </span>
                        )}
                      </Show>
                      <Show when={filedOf(change())}>
                        {(filed) => (
                          <span>
                            ·{" "}
                            <Link
                              to="/sessions/$session"
                              params={{ session: filed() }}
                              class={metaLink}
                            >
                              the session
                            </Link>
                          </span>
                        )}
                      </Show>
                    </TimelineMeta>
                  </TimelineItem>
                )}
              </For>
            </Timeline>
            <Show when={answer().changes.length === 0}>
              <p class="text-sm text-text-3">No change is kept.</p>
            </Show>
            <Show when={answer().changes.length === historyShown}>
              <p class="mt-4 text-sm text-text-3">
                The {historyShown} latest changes are shown. Agents read the
                rest with the tasks skill.
              </p>
            </Show>
          </>
        )}
      </Show>
    </DetailPanel>
  );
}
