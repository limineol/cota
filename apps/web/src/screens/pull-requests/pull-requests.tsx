import { ActivityDot, type ActivityState } from "@cota/ui/components/activity";
import { Alert, AlertDescription, AlertTitle } from "@cota/ui/components/alert";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FilterMenu, FilterMenuItem } from "@cota/ui/components/filter-menu";
import { CircleAlert } from "@cota/ui/components/icons";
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
import {
  ChecksDot,
  DiffSize,
  PullRequestLink,
  WholeText,
} from "@cota/ui/components/pull-request";
import { Segmented } from "@cota/ui/components/segmented";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Stat, StatLabel, StatNote, StatValue } from "@cota/ui/components/stat";
import {
  TaskGroup,
  TaskGroupHead,
  TaskList,
  TaskRow,
  TaskRowLine,
  TaskRowNote,
  TaskRows,
  TaskTitle,
} from "@cota/ui/components/task-list";
import { Link, useNavigate, useSearch } from "@tanstack/solid-router";
import { createMemo, For, Match, Repeat, Show, Switch } from "solid-js";
import {
  arranged,
  type Group,
  keyOf,
  nameOf,
  ownerOf,
  ownersOf,
  type View,
} from "#shared/domain/pull-requests.ts";
import { ago, span } from "#shared/domain/quantities.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { counted, millis, plural, when } from "#shared/words.ts";
import {
  type PullRequest,
  type PullRequestsAnswer,
  usePullRequests,
} from "./queries.ts";
import type { PullRequestsSearch } from "./search.ts";
import { checksLabel, groupWord, reasonWord } from "./words.ts";

const views: ReadonlyArray<{ readonly value: View; readonly label: string }> = [
  { value: "now", label: "Now" },
  { value: "drafts", label: "Drafts" },
  { value: "stale", label: "Stale" },
];

const groupDot: Record<Group, ActivityState> = {
  you: "asked",
  fix: "stalled",
  others: "your-turn",
  draft: "idle",
  stale: "idle",
};

const skeletonRows = 6;

export function PullRequests() {
  return (
    <NowProvider>
      <PullRequestsPage />
    </NowProvider>
  );
}

function PullRequestsPage() {
  const search = useSearch({ from: "/pull-requests" });
  const navigate = useNavigate({ from: "/pull-requests" });
  const now = useNow();
  const read = usePullRequests();

  const view = (): View => search().view ?? "now";
  const owners = () => search().owner ?? [];
  const show = (next: PullRequestsSearch) =>
    navigate({ search: next, replace: true, resetScroll: false });
  const chooseView = (next: View) =>
    show({
      ...(next === "now" ? {} : { view: next }),
      ...(owners().length === 0 ? {} : { owner: owners() }),
    });
  const toggleOwner = (owner: string, on: boolean) => {
    const next = on
      ? [...owners(), owner]
      : owners().filter((each) => each !== owner);
    show({
      ...(search().view === undefined ? {} : { view: search().view }),
      ...(next.length === 0 ? {} : { owner: next }),
    });
  };

  const pullRequests = () => read.data?.pullRequests ?? [];
  /** Every owner, and those chosen who have none open any more, so they can be unticked. */
  const everyOwner = createMemo(() => {
    const open = ownersOf(pullRequests());
    const gone = owners().filter(
      (owner) => !open.some((each) => each.owner === owner),
    );
    return [...open, ...gone.map((owner) => ({ owner, count: 0 }))];
  });
  const shown = createMemo(() =>
    pullRequests().filter(
      (each) => owners().length === 0 || owners().includes(ownerOf(each)),
    ),
  );
  const of = (group: Group) => shown().filter((each) => each.group === group);
  const groups = createMemo(() => arranged(shown(), view()));
  const failed = () => read.isError && read.data === undefined;
  const reading = () =>
    read.data?.readAt == null
      ? undefined
      : { ...read.data, readAt: read.data.readAt };

  const description = () => {
    if (failed()) return null;
    if (read.data === undefined) {
      return <Skeleton class="inline-block w-64 align-middle" />;
    }
    if (!read.data.configured) return "Not set up";
    const readAt = read.data.readAt;
    if (readAt === null) return "Not read yet";
    return `${counted(shown().length)} open, ${counted(of("you").length)} waiting on you, read ${ago(now() - millis(readAt))}`;
  };

  return (
    <Page class="@container">
      <PageHeader>
        <div>
          <PageTitle>Pull requests</PageTitle>
          <PageDescription>{description()}</PageDescription>
        </div>
        <Show when={read.data?.configured !== false}>
          <div class="flex items-center gap-2">
            <FilterMenu
              label="Owner"
              chosen={owners()}
              note="Counted in open pull requests"
            >
              <For each={everyOwner()}>
                {({ owner, count }) => (
                  <FilterMenuItem
                    checked={owners().includes(owner)}
                    onCheckedChange={(on) => toggleOwner(owner, on)}
                    count={counted(count)}
                    fraction={count / (everyOwner()[0]?.count || 1)}
                  >
                    {owner}
                  </FilterMenuItem>
                )}
              </For>
            </FilterMenu>
            <Segmented
              label="View"
              size="sm"
              value={view()}
              options={views}
              onValueChange={chooseView}
            />
          </div>
        </Show>
      </PageHeader>

      <Show when={read.isError && read.data !== undefined}>
        <Problem
          title="The hub could not read the pull requests."
          error={read.error}
          onRetry={() => read.refetch()}
        />
      </Show>
      <Show when={reading()?.failure}>
        {(failure) => <Failure failure={failure()} now={now()} />}
      </Show>

      <Show when={reading()}>
        <Figures of={of} now={now()} owner={owners()} />
      </Show>

      <ListPanel aria-label="Pull requests">
        <Switch>
          <Match when={failed()}>
            <ListPanelBody>
              <Problem
                inside
                title="The hub could not read the pull requests."
                error={read.error}
                onRetry={() => read.refetch()}
              />
            </ListPanelBody>
          </Match>
          <Match when={read.data?.configured === false}>
            <NotSetUp />
          </Match>
          <Match when={reading() === undefined ? read.data?.failure : null}>
            {(failure) => (
              <Empty role="alert">
                <EmptyTitle>{failureTitle}</EmptyTitle>
                <EmptyDescription>
                  {failure().detail} The hub tries again by itself.
                </EmptyDescription>
              </Empty>
            )}
          </Match>
          <Match when={reading() === undefined}>
            <TaskList aria-label="Pull requests loading">
              <TaskGroup>
                <TaskGroupHead>
                  <Skeleton class="w-24" />
                </TaskGroupHead>
                <TaskRows>
                  <Repeat count={skeletonRows}>
                    {() => <PullRequestSkeleton />}
                  </Repeat>
                </TaskRows>
              </TaskGroup>
            </TaskList>
          </Match>
          <Match when={groups().length === 0}>
            <Empty>
              <EmptyTitle>No pull request here.</EmptyTitle>
              <EmptyDescription>
                Another view or owner may have some.
              </EmptyDescription>
            </Empty>
          </Match>
          <Match when={groups().length > 0}>
            <TaskList>
              <For each={groups()} keyed={({ group }) => group}>
                {(each) => (
                  <TaskGroup aria-labelledby={`pull-requests-${each().group}`}>
                    <TaskGroupHead
                      headingId={`pull-requests-${each().group}`}
                      count={counted(each().rows.length)}
                    >
                      <ActivityDot activity={groupDot[each().group]} />
                      {groupWord[each().group]}
                    </TaskGroupHead>
                    <TaskRows>
                      <For each={each().rows} keyed={({ item }) => keyOf(item)}>
                        {(row) => (
                          <PullRequestRow
                            pullRequest={row().item}
                            under={row().under}
                            now={now()}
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
                {plural(
                  groups().reduce((sum, { rows }) => sum + rows.length, 0),
                  "pull request",
                )}{" "}
                of {counted(shown().length)} open
              </span>
              <Show when={read.data?.partial}>
                <span>
                  You have more open than GitHub gives: these are the 1,000
                  changed last.
                </span>
              </Show>
            </ListPanelFoot>
          </Match>
        </Switch>
      </ListPanel>
    </Page>
  );
}

const tiles: ReadonlyArray<{
  readonly group: Group;
  readonly view?: "drafts" | "stale";
}> = [
  { group: "you" },
  { group: "fix" },
  { group: "others" },
  { group: "draft", view: "drafts" },
];

const failureTitle = "The hub could not read GitHub.";

/** Why the latest reading failed, over the good one before it. */
function Failure(props: {
  readonly failure: NonNullable<PullRequestsAnswer["failure"]>;
  readonly now: number;
}) {
  return (
    <Alert variant="danger" class="mb-4.5">
      <CircleAlert />
      <AlertTitle>{failureTitle}</AlertTitle>
      <AlertDescription>
        {props.failure.detail} It tried at{" "}
        {when(millis(props.failure.at), props.now)}. Below is the last good
        reading.
      </AlertDescription>
    </Alert>
  );
}

function NotSetUp() {
  return (
    <Empty>
      <EmptyTitle>The hub has no GitHub token.</EmptyTitle>
      <EmptyDescription>
        Name one as <code>token</code> under <code>[github]</code> in the hub's
        configuration, <code>cota.toml</code>, and restart the hub. Your open
        pull requests then show here. The hub's operating guide says which token
        to make.
      </EmptyDescription>
    </Empty>
  );
}

function PullRequestSkeleton() {
  return (
    <TaskRow
      aria-hidden="true"
      aside={
        <>
          <Skeleton class="size-2" />
          <Skeleton class="w-20" />
          <Skeleton class="w-16" />
        </>
      }
    >
      <TaskRowLine>
        <Skeleton class="h-3.5 w-3/5" />
      </TaskRowLine>
      <TaskRowNote>
        <Skeleton class="w-2/5" />
      </TaskRowNote>
    </TaskRow>
  );
}

/** How many wait for each move, and how long the one left longest has been left. */
function Figures(props: {
  readonly of: (group: Group) => ReadonlyArray<PullRequest>;
  readonly owner: ReadonlyArray<string>;
  readonly now: number;
}) {
  return (
    <div class="mb-6 grid grid-cols-2 gap-2.5 @3xl:grid-cols-4">
      <For each={tiles}>
        {(tile) => {
          const pullRequests = () => props.of(tile.group);
          const leftLongest = () => pullRequests().at(-1);
          return (
            <Stat
              variant="tile"
              render={(rendered) => (
                <Link
                  {...rendered}
                  to="/pull-requests"
                  search={{
                    ...(tile.view === undefined ? {} : { view: tile.view }),
                    ...(props.owner.length === 0 ? {} : { owner: props.owner }),
                  }}
                />
              )}
            >
              <StatLabel>
                <ActivityDot activity={groupDot[tile.group]} />
                {groupWord[tile.group]}
              </StatLabel>
              <StatValue>{counted(pullRequests().length)}</StatValue>
              <StatNote>
                <Show when={leftLongest()} fallback="None">
                  {(each) =>
                    `Quietest for ${span(props.now - millis(each().updatedAt))}`
                  }
                </Show>
              </StatNote>
            </Stat>
          );
        }}
      </For>
    </div>
  );
}

/** One pull request: its title, where it is and why it is in its group, then its checks, size and last change. */
function PullRequestRow(props: {
  readonly pullRequest: PullRequest;
  readonly under: boolean;
  readonly now: number;
}) {
  const asked = () => props.pullRequest.reviewers;
  const isShortened = () => asked().length > 2;
  const review = () => {
    const { reason, reviewAskedAt } = props.pullRequest;
    if (reason !== "review") return "";
    const names = asked().slice(0, 2).join(", ");
    return [
      isShortened() ? `${names} and ${asked().length - 2} more` : names,
      reviewAskedAt === null ? "" : ago(props.now - millis(reviewAskedAt)),
    ]
      .filter((part) => part !== "")
      .join(", ");
  };
  const lastChange = () => ago(props.now - millis(props.pullRequest.updatedAt));
  return (
    <TaskRow
      under={props.under}
      aside={
        <>
          <ChecksDot
            state={props.pullRequest.checks}
            label={checksLabel(props.pullRequest)}
          />
          <span class="flex w-32 justify-end">
            <DiffSize
              added={counted(props.pullRequest.additions)}
              removed={counted(props.pullRequest.deletions)}
            />
          </span>
          <span class="w-20 text-right whitespace-nowrap">{lastChange()}</span>
        </>
      }
    >
      <TaskRowLine>
        <WholeText
          whole={props.pullRequest.title}
          render={(rendered) => (
            <TaskTitle
              {...rendered}
              href={props.pullRequest.url}
              target="_blank"
              rel="noreferrer"
            >
              {props.pullRequest.title}
            </TaskTitle>
          )}
        />
      </TaskRowLine>
      <TaskRowNote>
        <PullRequestLink href={props.pullRequest.url}>
          {nameOf(props.pullRequest)} #{props.pullRequest.number}
        </PullRequestLink>
        <span class="text-text-2">{reasonWord(props.pullRequest)}</span>
        <Show when={review()}>
          {(names) => (
            <WholeText
              whole={asked().join(", ")}
              shortened={isShortened()}
              render={(rendered) => (
                <span {...rendered} tabindex={isShortened() ? 0 : undefined}>
                  {names()}
                </span>
              )}
            />
          )}
        </Show>
        <span class="flex items-center gap-2.5 @2xl/panel:hidden">
          <ChecksDot
            state={props.pullRequest.checks}
            label={checksLabel(props.pullRequest)}
          />
          <DiffSize
            added={counted(props.pullRequest.additions)}
            removed={counted(props.pullRequest.deletions)}
          />
          {lastChange()}
        </span>
      </TaskRowNote>
    </TaskRow>
  );
}
