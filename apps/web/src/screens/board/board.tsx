import { ActivityDot } from "@cota/ui/components/activity";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFoot,
} from "@cota/ui/components/list-panel";
import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import { Segmented } from "@cota/ui/components/segmented";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Stat, StatLabel, StatNote, StatValue } from "@cota/ui/components/stat";
import {
  TaskGroup,
  TaskGroupHead,
  TaskList,
  TaskNumber,
  TaskRows,
  TaskTitle,
} from "@cota/ui/components/task-list";
import { TodoMeter } from "@cota/ui/components/todo-meter";
import { Link, useNavigate, useSearch } from "@tanstack/solid-router";
import { createMemo, For, Match, Repeat, Show, Switch } from "solid-js";
import {
  grouped,
  isClosed,
  offersDone,
  type Status,
  sessionsOf,
  tallyOf,
  waitingOn,
} from "#shared/domain/board.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { counted, plural } from "#shared/words.ts";
import {
  type BoardAnswer,
  type BoardSession,
  type BoardSubtask,
  type BoardTask,
  useBoard,
} from "./queries.ts";
import {
  LinkChips,
  SessionRow,
  StatusBeside,
  StatusMark,
  TaskItemRow,
  TaskSkeleton,
} from "./rows.tsx";
import type { BoardSearch } from "./search.ts";
import { statusWord } from "./words.ts";

type View = "waiting" | "all";

const views: ReadonlyArray<{ readonly value: View; readonly label: string }> = [
  { value: "waiting", label: "Waiting on you" },
  { value: "all", label: "All tasks" },
];

const skeletonRows = 6;

/** The sessions the board read, by id, and each item's sessions among them. */
const sessionsBy = (answer: BoardAnswer) => {
  const byId = new Map<string, BoardSession>(
    [...answer.sessions, ...answer.unfiled].map((session) => [
      session.id,
      session,
    ]),
  );
  const activityOf = (id: string) => byId.get(id)?.activity;
  const of = (ids: ReadonlyArray<string>) =>
    ids.flatMap((id) => {
      const session = byId.get(id);
      return session === undefined ? [] : [session];
    });
  return { byId, activityOf, of };
};

type Sessions = ReturnType<typeof sessionsBy>;

export function Board() {
  return (
    <NowProvider>
      <BoardPage />
    </NowProvider>
  );
}

function BoardPage() {
  const search = useSearch({ from: "/board" });
  const navigate = useNavigate({ from: "/board" });
  const now = useNow();
  const board = useBoard();

  const view = (): View => search().view ?? "waiting";
  const chooseView = (next: View) =>
    navigate({
      search: (previous: BoardSearch) =>
        next === "waiting" ? {} : { ...previous, view: next },
      replace: true,
      resetScroll: false,
    });

  const sessions = createMemo(() =>
    board.data === undefined ? undefined : sessionsBy(board.data),
  );
  const waiting = createMemo(() => {
    const answer = board.data;
    const by = sessions();
    if (answer === undefined || by === undefined) return [];
    return waitingOn<BoardSubtask, BoardTask>(answer.tasks, by.activityOf);
  });
  const groups = createMemo(() =>
    board.data === undefined
      ? []
      : grouped<BoardSubtask, BoardTask>(board.data.tasks),
  );
  const open = () =>
    (board.data?.tasks ?? []).filter((task) => !isClosed(task.status)).length;

  const failed = () => board.isError && board.data === undefined;

  const description = () => {
    const answer = board.data;
    if (answer === undefined) {
      return failed() ? null : (
        <Skeleton class="inline-block w-64 align-middle" />
      );
    }
    if (answer.tasks.length === 0) return "No tasks yet";
    return `${plural(open(), "task")} open, ${waiting().length} waiting on you`;
  };

  return (
    <Page class="@container">
      <PageHeader>
        <div>
          <PageTitle>Board</PageTitle>
          <PageDescription>{description()}</PageDescription>
        </div>
        <Segmented
          label="View"
          size="sm"
          value={view()}
          options={views}
          onValueChange={chooseView}
        />
      </PageHeader>

      <Show when={board.data}>
        {(answer) => (
          <Show when={answer().tasks.length > 0}>
            <Figures
              answer={answer()}
              waiting={waiting()}
              sessions={sessions()}
            />
          </Show>
        )}
      </Show>

      <Switch>
        <Match when={failed()}>
          <ListPanel aria-label="The board">
            <ListPanelBody>
              <Problem
                inside
                title="The hub could not read the board."
                error={board.error}
                onRetry={() => board.refetch()}
              />
            </ListPanelBody>
          </ListPanel>
        </Match>
        <Match when={board.data === undefined}>
          <ListPanel aria-label="The board">
            <TaskList aria-label="Tasks loading">
              <TaskGroup>
                <TaskGroupHead>
                  <Skeleton class="w-24" />
                </TaskGroupHead>
                <TaskRows>
                  <Repeat count={skeletonRows}>{() => <TaskSkeleton />}</Repeat>
                </TaskRows>
              </TaskGroup>
            </TaskList>
          </ListPanel>
        </Match>
        <Match when={view() === "waiting" ? board.data : undefined}>
          {(answer) => (
            <WaitingView
              answer={answer()}
              waiting={waiting()}
              sessions={sessions()}
              now={now()}
            />
          )}
        </Match>
        <Match when={view() === "all"}>
          <ListPanel aria-label="Every task">
            <Show when={groups().length > 0} fallback={<NoTasks />}>
              <TaskList>
                <For each={groups()} keyed={(group) => group.status}>
                  {(group) => (
                    <TaskGroup aria-labelledby={`group-${group().status}`}>
                      <TaskGroupHead
                        headingId={`group-${group().status}`}
                        count={counted(group().tasks.length)}
                      >
                        <StatusBeside status={group().status} />
                        {statusWord[group().status]}
                      </TaskGroupHead>
                      <TaskRows>
                        <For each={group().tasks} keyed={(task) => task.number}>
                          {(task) => (
                            <TaskWithSubtasks
                              task={task()}
                              now={now()}
                              sessions={sessions()}
                            />
                          )}
                        </For>
                      </TaskRows>
                    </TaskGroup>
                  )}
                </For>
              </TaskList>
              <ListPanelFoot>
                <span>
                  {plural(board.data?.tasks.length ?? 0, "task")}, {open()} open
                </span>
              </ListPanelFoot>
            </Show>
          </ListPanel>
        </Match>
      </Switch>
    </Page>
  );
}

/** The board in four figures: what waits on the owner, then the tasks of each status. */
function Figures(props: {
  readonly answer: BoardAnswer;
  readonly waiting: ReturnType<typeof waitingOn<BoardSubtask, BoardTask>>;
  readonly sessions: Sessions | undefined;
}) {
  const of = (status: Status) =>
    props.answer.tasks.filter((task) => task.status === status).length;
  const waitingSessions = () =>
    props.waiting.reduce((sum, { waiting }) => sum + waiting.length, 0) +
    props.answer.unfiled.length;
  const ready = () => props.answer.tasks.filter(offersDone).length;
  const todos = () => {
    const all = props.answer.tasks
      .filter((task) => task.status === "in-progress")
      .flatMap((task) => [
        ...task.todos,
        ...task.subtasks.flatMap((subtask) => subtask.todos),
      ]);
    return {
      ticked: all.filter(({ ticked }) => ticked).length,
      all: all.length,
    };
  };
  return (
    <div class="mb-6 grid grid-cols-2 gap-2.5 @3xl:grid-cols-4">
      <Stat
        variant="tile"
        render={(rendered) => <Link {...rendered} to="/board" />}
      >
        <StatLabel>
          <ActivityDot activity="asked" />
          Waiting on you
        </StatLabel>
        <StatValue>{counted(props.waiting.length)}</StatValue>
        <StatNote>
          {waitingSessions() === 0
            ? "No session asked you or stalled"
            : `${plural(waitingSessions(), "session")} asked you or stalled`}
        </StatNote>
      </Stat>
      <Stat
        variant="tile"
        render={(rendered) => (
          <Link {...rendered} to="/board" search={{ view: "all" }} />
        )}
      >
        <StatLabel>
          <StatusBeside status="in-progress" />
          In progress
        </StatLabel>
        <StatValue>{counted(of("in-progress"))}</StatValue>
        <StatNote>
          <Show
            when={todos().all > 0}
            fallback={ready() > 0 ? `${ready()} ready to set done` : "No todos"}
          >
            <TodoMeter
              ticked={todos().ticked}
              all={todos().all}
              label="Their todos ticked"
            />
          </Show>
        </StatNote>
      </Stat>
      <Stat
        variant="tile"
        render={(rendered) => (
          <Link {...rendered} to="/board" search={{ view: "all" }} />
        )}
      >
        <StatLabel>
          <StatusBeside status="todo" />
          To do
        </StatLabel>
        <StatValue>{counted(of("todo"))}</StatValue>
        <StatNote>Not started</StatNote>
      </Stat>
      <Stat
        variant="tile"
        render={(rendered) => (
          <Link {...rendered} to="/board" search={{ view: "all" }} />
        )}
      >
        <StatLabel>
          <StatusBeside status="done" />
          Done
        </StatLabel>
        <StatValue>{counted(of("done"))}</StatValue>
        <StatNote>
          {of("dropped") === 0
            ? "None dropped"
            : `${counted(of("dropped"))} dropped`}
        </StatNote>
      </Stat>
    </div>
  );
}

function NoTasks() {
  return (
    <Empty>
      <EmptyTitle>There are no tasks yet.</EmptyTitle>
      <EmptyDescription>
        Agents make them with the tasks skill as they start a piece of work.
      </EmptyDescription>
    </Empty>
  );
}

function TaskWithSubtasks(props: {
  readonly task: BoardTask;
  readonly now: number;
  readonly sessions: Sessions | undefined;
}) {
  const activityOf = (id: string) => props.sessions?.activityOf(id);
  const of = (ids: ReadonlyArray<string>) => props.sessions?.of(ids) ?? [];
  return (
    <>
      <TaskItemRow
        item={props.task}
        subtask={false}
        tally={tallyOf(props.task, activityOf)}
        sessions={of(sessionsOf(props.task))}
        now={props.now}
        ready={offersDone(props.task)}
      />
      <For each={props.task.subtasks} keyed={(subtask) => subtask.number}>
        {(subtask) => (
          <TaskItemRow
            item={subtask()}
            subtask
            tally={tallyOf({ ...subtask(), subtasks: [] }, activityOf)}
            sessions={of(subtask().sessions)}
            now={props.now}
          />
        )}
      </For>
    </>
  );
}

function WaitingView(props: {
  readonly answer: BoardAnswer;
  readonly waiting: ReturnType<typeof waitingOn<BoardSubtask, BoardTask>>;
  readonly sessions: Sessions | undefined;
  readonly now: number;
}) {
  const of = (ids: ReadonlyArray<string>) => props.sessions?.of(ids) ?? [];
  return (
    <div class="flex flex-col gap-6">
      <ListPanel aria-label="Waiting on you">
        <Show
          when={props.waiting.length > 0}
          fallback={
            props.answer.tasks.length === 0 ? (
              <NoTasks />
            ) : (
              <Empty>
                <EmptyTitle>No task waits on you.</EmptyTitle>
                <EmptyDescription>
                  No session filed under a task has asked you or stalled.
                </EmptyDescription>
              </Empty>
            )
          }
        >
          <TaskList>
            <For each={props.waiting} keyed={({ task }) => task.number}>
              {(entry) => (
                <WaitingTask
                  task={entry().task}
                  waiting={of(entry().waiting)}
                  now={props.now}
                />
              )}
            </For>
          </TaskList>
        </Show>
      </ListPanel>

      <Show when={props.answer.unfiled.length > 0}>
        <ListPanel aria-label="Sessions filed nowhere">
          <TaskList>
            <TaskGroup aria-labelledby="filed-nowhere">
              <TaskGroupHead
                headingId="filed-nowhere"
                count={counted(props.answer.unfiled.length)}
                end={
                  <span class="hidden text-text-3 @2xl/panel:inline">
                    Sessions on no task that asked you or stalled today
                  </span>
                }
              >
                Filed nowhere
              </TaskGroupHead>
              <TaskRows>
                <For
                  each={props.answer.unfiled}
                  keyed={(session) => session.id}
                >
                  {(session) => (
                    <SessionRow
                      session={session()}
                      under={false}
                      now={props.now}
                    />
                  )}
                </For>
              </TaskRows>
            </TaskGroup>
          </TaskList>
        </ListPanel>
      </Show>
    </div>
  );
}

/** A task in the waiting view: its band, then each of its sessions that waits on the owner. */
function WaitingTask(props: {
  readonly task: BoardTask;
  readonly waiting: ReadonlyArray<BoardSession>;
  readonly now: number;
}) {
  const id = () => `waiting-${props.task.number}`;
  const todos = () => {
    const all = [
      ...props.task.todos,
      ...props.task.subtasks.flatMap((subtask) => subtask.todos),
    ];
    return {
      ticked: all.filter(({ ticked }) => ticked).length,
      all: all.length,
    };
  };
  return (
    <TaskGroup aria-labelledby={id()}>
      <TaskGroupHead
        headingId={id()}
        end={
          <>
            <span class="hidden items-center gap-1.5 @3xl/panel:flex">
              <LinkChips links={props.task.links} />
            </span>
            <Show when={todos().all > 0}>
              <span class="hidden @2xl/panel:flex">
                <TodoMeter
                  ticked={todos().ticked}
                  all={todos().all}
                  label="Todos ticked"
                />
              </span>
            </Show>
          </>
        }
      >
        <StatusMark status={props.task.status} />
        <TaskNumber>#{props.task.number}</TaskNumber>
        <TaskTitle
          render={(rendered) => (
            <Link
              {...rendered}
              to="/board/$task"
              params={{ task: String(props.task.number) }}
            />
          )}
        >
          {props.task.title}
        </TaskTitle>
      </TaskGroupHead>
      <TaskRows>
        <For each={props.waiting} keyed={(session) => session.id}>
          {(session) => (
            <SessionRow session={session()} under now={props.now} />
          )}
        </For>
      </TaskRows>
    </TaskGroup>
  );
}
