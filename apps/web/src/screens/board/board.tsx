import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFoot,
  ListPanelHead,
} from "@cota/ui/components/list-panel";
import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import { Segmented } from "@cota/ui/components/segmented";
import { Skeleton } from "@cota/ui/components/skeleton";
import { SwitchField } from "@cota/ui/components/switch";
import { Table, TableBody } from "@cota/ui/components/table";
import { useNavigate, useSearch } from "@tanstack/solid-router";
import { createMemo, For, Match, Repeat, Show, Switch } from "solid-js";
import {
  isClosed,
  offersDone,
  ordered,
  sessionsOf,
  tallyOf,
  waitingOn,
} from "#shared/domain/board.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { plural } from "#shared/words.ts";
import {
  type BoardAnswer,
  type BoardSession,
  type BoardSubtask,
  type BoardTask,
  useBoard,
} from "./queries.ts";
import {
  SessionRow,
  SessionsHead,
  TaskRow,
  TaskSkeleton,
  TasksHead,
  WaitingTaskRow,
} from "./rows.tsx";
import type { BoardSearch } from "./search.ts";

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
  const inPlace = () => search().closed === "in-place";
  const choose = (change: (previous: BoardSearch) => BoardSearch) =>
    navigate({ search: change, replace: true, resetScroll: false });
  const chooseView = (next: View) =>
    choose(({ view: _view, ...rest }) =>
      next === "waiting" ? rest : { ...rest, view: next },
    );
  const chooseInPlace = (on: boolean) =>
    choose(({ closed: _closed, ...rest }) =>
      on ? { ...rest, closed: "in-place" } : rest,
    );

  const sessions = createMemo(() =>
    board.data === undefined ? undefined : sessionsBy(board.data),
  );
  const waiting = createMemo(() => {
    const answer = board.data;
    const by = sessions();
    if (answer === undefined || by === undefined) return [];
    return waitingOn<BoardSubtask, BoardTask>(answer.tasks, by.activityOf);
  });
  const tasks = createMemo(() =>
    board.data === undefined
      ? []
      : ordered<BoardSubtask, BoardTask>(board.data.tasks, inPlace()),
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
            <ListPanelBody>
              <Table aria-label="Tasks loading">
                <TasksHead first="Task" />
                <TableBody>
                  <Repeat count={skeletonRows}>{() => <TaskSkeleton />}</Repeat>
                </TableBody>
              </Table>
            </ListPanelBody>
          </ListPanel>
        </Match>
        <Match when={view() === "waiting" ? board.data : undefined}>
          {(answer) => (
            <WaitingView answer={answer()} waiting={waiting()} now={now()} />
          )}
        </Match>
        <Match when={view() === "all"}>
          <ListPanel aria-label="Every task">
            <ListPanelHead>
              <SwitchField checked={inPlace()} onCheckedChange={chooseInPlace}>
                Done and dropped in place
              </SwitchField>
            </ListPanelHead>
            <ListPanelBody>
              <Show when={tasks().length > 0} fallback={<NoTasks />}>
                <Table aria-label="Tasks">
                  <TasksHead first="Task" />
                  <For each={tasks()} keyed={(task) => task.number}>
                    {(task) => (
                      <TableBody>
                        <TaskWithSubtasks
                          task={task()}
                          now={now()}
                          sessions={sessions()}
                        />
                      </TableBody>
                    )}
                  </For>
                </Table>
              </Show>
            </ListPanelBody>
            <Show when={tasks().length > 0}>
              <ListPanelFoot>
                <span>
                  {plural(tasks().length, "task")}, {open()} open
                </span>
              </ListPanelFoot>
            </Show>
          </ListPanel>
        </Match>
      </Switch>
    </Page>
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
  readonly sessions: ReturnType<typeof sessionsBy> | undefined;
}) {
  const activityOf = (id: string) => props.sessions?.activityOf(id);
  const of = (ids: ReadonlyArray<string>) => props.sessions?.of(ids) ?? [];
  return (
    <>
      <TaskRow
        item={props.task}
        subtask={false}
        tally={tallyOf(props.task, activityOf)}
        sessions={of(sessionsOf(props.task))}
        now={props.now}
        ready={offersDone(props.task)}
      />
      <For each={props.task.subtasks} keyed={(subtask) => subtask.number}>
        {(subtask) => (
          <TaskRow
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
  readonly now: number;
}) {
  const byId = createMemo(() => sessionsBy(props.answer));
  return (
    <div class="flex flex-col gap-6">
      <ListPanel aria-label="Tasks waiting on you">
        <ListPanelBody>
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
            <Table aria-label="Waiting on you">
              <SessionsHead first="Task" second="Status" />
              <For each={props.waiting} keyed={({ task }) => task.number}>
                {(entry) => (
                  <TableBody>
                    <WaitingTask
                      task={entry().task}
                      waiting={byId().of(entry().waiting)}
                      now={props.now}
                    />
                  </TableBody>
                )}
              </For>
            </Table>
          </Show>
        </ListPanelBody>
      </ListPanel>

      <Show when={props.answer.unfiled.length > 0}>
        <ListPanel aria-label="Sessions filed nowhere">
          <ListPanelHead>
            <h2 class="text-sm font-medium text-text">Filed nowhere</h2>
          </ListPanelHead>
          <ListPanelBody>
            <Table aria-label="Filed nowhere">
              <SessionsHead first="Session" second="Activity" />
              <TableBody>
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
              </TableBody>
            </Table>
          </ListPanelBody>
        </ListPanel>
      </Show>
    </div>
  );
}

/** A task in the waiting view: its row, then each of its sessions that waits on the owner. */
function WaitingTask(props: {
  readonly task: BoardTask;
  readonly waiting: ReadonlyArray<BoardSession>;
  readonly now: number;
}) {
  return (
    <>
      <WaitingTaskRow task={props.task} />
      <For each={props.waiting} keyed={(session) => session.id}>
        {(session) => <SessionRow session={session()} under now={props.now} />}
      </For>
    </>
  );
}
