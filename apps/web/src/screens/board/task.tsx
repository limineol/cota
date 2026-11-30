import { BackLink } from "@cota/ui/components/back-link";
import { Button, buttonVariants } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { Check } from "@cota/ui/components/icons";
import { ListPanel, ListPanelBody } from "@cota/ui/components/list-panel";
import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
  Section,
  SectionDescription,
  SectionHeader,
  SectionTitle,
} from "@cota/ui/components/page";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Table, TableBody } from "@cota/ui/components/table";
import { Link, useParams } from "@tanstack/solid-router";
import { createMemo, For, Show } from "solid-js";
import { useApiMutation } from "#shared/api.ts";
import { offersDone, sessionsOf, tallyOf } from "#shared/domain/board.ts";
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
  SessionRow,
  SessionsHead,
  TaskRow,
  TasksHead,
} from "./rows.tsx";
import { didOf, statusWord } from "./words.ts";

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
      <Skeleton class="mb-10 w-1/3" />
      <Skeleton class="mb-10 h-24 w-full" />
      <Skeleton class="h-48 w-full" />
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
  const sessions = () =>
    sessionsOf(item()).flatMap((id) => {
      const session = byId().get(id);
      return session === undefined ? [] : [session];
    });
  const unread = () => new Set(sessionsOf(item())).size - sessions().length;
  const dates = () => datesOf(sessions());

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

  return (
    <>
      <PageHeader>
        <div class="min-w-0">
          <Show when={props.found.parent}>
            {(parent) => (
              <p class="mb-1 text-sm text-text-3">
                A subtask of{" "}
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
          <PageTitle>{item().title}</PageTitle>
          <PageDescription>{description()}</PageDescription>
        </div>
        <Show when={offersDone(item())}>
          <div class="flex flex-col items-end gap-1">
            <Button
              size="sm"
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
      </PageHeader>

      <Section aria-labelledby="notes">
        <SectionHeader>
          <SectionTitle id="notes">Notes</SectionTitle>
        </SectionHeader>
        <Show
          when={item().notes !== "" ? item().notes : undefined}
          fallback={<p class="text-sm text-text-3">No notes.</p>}
        >
          {(notes) => (
            <p class="max-w-prose text-sm whitespace-pre-wrap text-text-2">
              {notes()}
            </p>
          )}
        </Show>
      </Section>

      <Section aria-labelledby="todos">
        <SectionHeader>
          <div>
            <SectionTitle id="todos">Todos</SectionTitle>
            <SectionDescription>
              {item().todos.length === 0
                ? "None"
                : `${counted(item().todos.filter(({ ticked }) => ticked).length)} of ${counted(item().todos.length)} ticked`}
            </SectionDescription>
          </div>
        </SectionHeader>
        <Show when={item().todos.length > 0}>
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <For each={item().todos} keyed={(todo) => todo.id}>
              {(todo) => (
                <li class="flex items-start gap-2 text-sm">
                  <span
                    class={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-block border ${todo().ticked ? "border-text bg-text text-on-text" : "border-text-3"}`}
                  >
                    <Show when={todo().ticked}>
                      <Check aria-hidden="true" class="size-3" />
                    </Show>
                  </span>
                  <span class={todo().ticked ? "text-text-3" : "text-text"}>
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
      </Section>

      <Show when={props.found.parent === null && item().subtasks.length > 0}>
        <Section aria-labelledby="subtasks">
          <SectionHeader>
            <SectionTitle id="subtasks">Subtasks</SectionTitle>
          </SectionHeader>
          <ListPanel>
            <ListPanelBody>
              <Table aria-label="Subtasks">
                <TasksHead first="Subtask" />
                <TableBody>
                  <For
                    each={item().subtasks}
                    keyed={(subtask) => subtask.number}
                  >
                    {(subtask) => (
                      <TaskRow
                        item={subtask()}
                        subtask={false}
                        tally={tallyOf(
                          { ...subtask(), subtasks: [] },
                          activityOf,
                        )}
                        sessions={subtask().sessions.flatMap((id) => {
                          const session = byId().get(id);
                          return session === undefined ? [] : [session];
                        })}
                        now={now()}
                      />
                    )}
                  </For>
                </TableBody>
              </Table>
            </ListPanelBody>
          </ListPanel>
        </Section>
      </Show>

      <Section aria-labelledby="links">
        <SectionHeader>
          <SectionTitle id="links">Links</SectionTitle>
        </SectionHeader>
        <Show
          when={item().links.length > 0}
          fallback={<p class="text-sm text-text-3">No links.</p>}
        >
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <For each={item().links} keyed={(link) => link.id}>
              {(link) => (
                <li class="min-w-0 truncate text-sm">
                  <a
                    href={link().url}
                    target="_blank"
                    rel="noreferrer"
                    class="text-text underline decoration-text-3 underline-offset-3 hover:decoration-text"
                  >
                    {link().label !== "" ? link().label : link().shown}
                  </a>
                  <span class="ml-2 text-text-3">{link().url}</span>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Section>

      <Section aria-labelledby="sessions">
        <SectionHeader>
          <div>
            <SectionTitle id="sessions">Sessions</SectionTitle>
            <SectionDescription>
              {props.found.parent === null && item().subtasks.length > 0
                ? "Its own and its subtasks'"
                : plural(new Set(sessionsOf(item())).size, "session")}
              {unread() > 0
                ? `; ${plural(unread(), "session")} with no request in the log`
                : ""}
            </SectionDescription>
          </div>
        </SectionHeader>
        <Show
          when={sessions().length > 0}
          fallback={
            <p class="text-sm text-text-3">No session is filed here.</p>
          }
        >
          <ListPanel>
            <ListPanelBody>
              <Table aria-label="Sessions">
                <SessionsHead first="Session" second="Activity" />
                <TableBody>
                  <For each={sessions()} keyed={(session) => session.id}>
                    {(session) => (
                      <SessionRow
                        session={session()}
                        under={false}
                        now={now()}
                      />
                    )}
                  </For>
                </TableBody>
              </Table>
            </ListPanelBody>
          </ListPanel>
        </Show>
      </Section>

      <History task={item().number} now={now()} />
    </>
  );
}

/** The session a filing change files or takes off. */
const filedOf = (change: TaskChange) =>
  change.what === "filing" ? change.filing : null;

function Who(props: { readonly change: TaskChange }) {
  return (
    <span class="font-medium text-text">
      {props.change.by.kind === "owner" ? "You" : props.change.by.name}
    </span>
  );
}

function History(props: { readonly task: number; readonly now: number }) {
  const history = useHistory(() => props.task);
  return (
    <Section aria-labelledby="history">
      <SectionHeader>
        <div>
          <SectionTitle id="history">History</SectionTitle>
          <SectionDescription>
            Every change to it and its subtasks, newest first
          </SectionDescription>
        </div>
      </SectionHeader>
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
            <div aria-hidden="true" class="flex flex-col gap-2">
              <Skeleton class="w-2/3" />
              <Skeleton class="w-1/2" />
              <Skeleton class="w-3/5" />
            </div>
          )
        }
      >
        {(answer) => (
          <>
            <ol class="m-0 flex list-none flex-col gap-2.5 p-0">
              <For each={answer().changes} keyed={(change) => change.id}>
                {(change) => (
                  <li class="text-sm">
                    <p class="text-text-2">
                      <Show when={change().of !== props.task}>
                        <span class="text-text-3">#{change().of}: </span>
                      </Show>
                      <Who change={change()} /> {didOf(change())}
                    </p>
                    <p class="mt-0.5 text-xs text-text-3">
                      {when(millis(change().at), props.now)}
                      <Show when={change().machine}>
                        {(machine) => (
                          <>
                            {" · on "}
                            <Name kind="machine" value={machine()} />
                          </>
                        )}
                      </Show>
                      <Show when={change().session}>
                        {(session) => (
                          <>
                            {" · "}
                            <Link
                              to="/sessions/$session"
                              params={{ session: session() }}
                              class="underline decoration-text-3 underline-offset-3 hover:text-text"
                            >
                              in its session
                            </Link>
                          </>
                        )}
                      </Show>
                      <Show when={filedOf(change())}>
                        {(filed) => (
                          <>
                            {" · "}
                            <Link
                              to="/sessions/$session"
                              params={{ session: filed() }}
                              class="underline decoration-text-3 underline-offset-3 hover:text-text"
                            >
                              the session
                            </Link>
                          </>
                        )}
                      </Show>
                    </p>
                  </li>
                )}
              </For>
            </ol>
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
    </Section>
  );
}
