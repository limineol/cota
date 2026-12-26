import { ActivityDot, type ActivityState } from "@cota/ui/components/activity";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FilterMenu, FilterMenuItem } from "@cota/ui/components/filter-menu";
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
  type ChecksState,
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
import { createMemo, For, Match, Show, Switch } from "solid-js";
import { ago, span } from "#shared/domain/quantities.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { counted, plural } from "#shared/words.ts";
import { type Group, type Pull, usePulls } from "./queries.ts";
import type { PullsSearch } from "./search.ts";

type View = "now" | "drafts" | "stale";

const views: ReadonlyArray<{ readonly value: View; readonly label: string }> = [
  { value: "now", label: "Now" },
  { value: "drafts", label: "Drafts" },
  { value: "stale", label: "Stale" },
];

const groupsOf: Record<View, ReadonlyArray<Group>> = {
  now: ["you", "fix", "waiting"],
  drafts: ["draft"],
  stale: ["stale"],
};

const groupWord: Record<Group, string> = {
  you: "Your move",
  fix: "Needs fixing",
  waiting: "Waiting on others",
  draft: "Drafts",
  stale: "Untouched for 14 days",
};

const groupDot: Record<Group, ActivityState> = {
  you: "asked",
  fix: "stalled",
  waiting: "your-turn",
  draft: "idle",
  stale: "idle",
};

const ownerOf = (pull: Pull) => pull.repo.split("/")[0] ?? pull.repo;
const nameOf = (pull: Pull) => pull.repo.split("/")[1] ?? pull.repo;
const updated = (pull: Pull) => Date.parse(pull.updatedAt);

/** Pull requests newest first, each stacked one after the one it starts from. */
const stacked = (pulls: ReadonlyArray<Pull>) => {
  const here = new Set(pulls.map(({ id }) => id));
  const newest = [...pulls].sort((a, b) => updated(b) - updated(a));
  const withStack = (
    pull: Pull,
    under: boolean,
  ): ReadonlyArray<{ readonly pull: Pull; readonly under: boolean }> => [
    { pull, under },
    ...newest
      .filter(({ on }) => on === pull.id)
      .flatMap((next) => withStack(next, true)),
  ];
  return newest
    .filter(({ on }) => on === null || !here.has(on))
    .flatMap((pull) => withStack(pull, false));
};

export function Pulls() {
  return (
    <NowProvider>
      <PullsPage />
    </NowProvider>
  );
}

function PullsPage() {
  const search = useSearch({ from: "/pulls" });
  const navigate = useNavigate({ from: "/pulls" });
  const now = useNow();
  const read = usePulls();

  const view = (): View => search().view ?? "now";
  const owners = () => search().owner ?? [];
  const show = (next: PullsSearch) =>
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

  const counts = createMemo(() => {
    const by = new Map<string, number>();
    for (const pull of read.data?.pulls ?? []) {
      by.set(ownerOf(pull), (by.get(ownerOf(pull)) ?? 0) + 1);
    }
    return [...by].sort((a, b) => b[1] - a[1]);
  });
  const shown = createMemo(() =>
    (read.data?.pulls ?? []).filter(
      (pull) => owners().length === 0 || owners().includes(ownerOf(pull)),
    ),
  );
  const of = (group: Group) => shown().filter((pull) => pull.group === group);
  const groups = createMemo(() =>
    groupsOf[view()].flatMap((group) => {
      const pulls = of(group);
      return pulls.length === 0 ? [] : [{ group, rows: stacked(pulls) }];
    }),
  );
  const failed = () => read.isError && read.data === undefined;

  return (
    <Page class="@container">
      <PageHeader>
        <div>
          <PageTitle>Pull requests</PageTitle>
          <PageDescription>
            <Show
              when={read.data}
              fallback={
                failed() ? null : (
                  <Skeleton class="inline-block w-64 align-middle" />
                )
              }
            >
              {(answer) =>
                `${counted(shown().length)} open, ${counted(of("you").length)} waiting on you, read ${ago(now() - Date.parse(answer().readAt))}`
              }
            </Show>
          </PageDescription>
        </div>
        <div class="flex items-center gap-2">
          <FilterMenu
            label="Owner"
            chosen={owners()}
            note="Counted in open pull requests"
          >
            <For each={counts()}>
              {([owner, count]) => (
                <FilterMenuItem
                  checked={owners().includes(owner)}
                  onCheckedChange={(on) => toggleOwner(owner, on)}
                  count={counted(count)}
                  fraction={count / (counts()[0]?.[1] ?? 1)}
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
      </PageHeader>

      <Show when={read.data}>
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
          <Match when={read.data !== undefined && groups().length === 0}>
            <Empty>
              <EmptyTitle>No pull request here.</EmptyTitle>
              <EmptyDescription>
                Another view or owner may have some.
              </EmptyDescription>
            </Empty>
          </Match>
          <Match when={read.data !== undefined}>
            <TaskList>
              <For each={groups()} keyed={({ group }) => group}>
                {(each) => (
                  <TaskGroup aria-labelledby={`pulls-${each().group}`}>
                    <TaskGroupHead
                      headingId={`pulls-${each().group}`}
                      count={counted(each().rows.length)}
                    >
                      <ActivityDot activity={groupDot[each().group]} />
                      {groupWord[each().group]}
                    </TaskGroupHead>
                    <TaskRows>
                      <For each={each().rows} keyed={({ pull }) => pull.id}>
                        {(row) => (
                          <PullRow
                            pull={row().pull}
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
  { group: "waiting" },
  { group: "draft", view: "drafts" },
];

/** How many wait for each move, and how long the one left longest has been left. */
function Figures(props: {
  readonly of: (group: Group) => ReadonlyArray<Pull>;
  readonly owner: ReadonlyArray<string>;
  readonly now: number;
}) {
  return (
    <div class="mb-6 grid grid-cols-2 gap-2.5 @3xl:grid-cols-4">
      <For each={tiles}>
        {(tile) => {
          const pulls = () => props.of(tile.group);
          return (
            <Stat
              variant="tile"
              render={(rendered) => (
                <Link
                  {...rendered}
                  to="/pulls"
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
              <StatValue>{counted(pulls().length)}</StatValue>
              <StatNote>
                {pulls().length === 0
                  ? "None"
                  : `Quietest for ${span(props.now - Math.min(...pulls().map(updated)))}`}
              </StatNote>
            </Stat>
          );
        }}
      </For>
    </div>
  );
}

const checksOf = ({
  checks,
}: Pull): { readonly state: ChecksState; readonly label: string } => {
  if (checks.failing.length > 0) {
    return { state: "failed", label: `Failed: ${checks.failing.join(", ")}` };
  }
  if (checks.running > 0) return { state: "running", label: "Checks running" };
  return checks.passed > 0
    ? { state: "passed", label: "Checks passed" }
    : { state: "none", label: "No checks" };
};

/** One pull request: its title, where it is and why it is in its group, then its checks, size and last change. */
function PullRow(props: {
  readonly pull: Pull;
  readonly under: boolean;
  readonly now: number;
}) {
  const reviewers = () => {
    const { asked, askedAt } = props.pull;
    if (asked.length === 0) return null;
    const since =
      askedAt === null ? "" : `, ${ago(props.now - Date.parse(askedAt))}`;
    return `${asked.slice(0, 2).join(", ")}${asked.length > 2 ? ` and ${asked.length - 2} more` : ""}${since}`;
  };
  const checks = () => checksOf(props.pull);
  return (
    <TaskRow
      under={props.under}
      aside={
        <>
          <ChecksDot state={checks().state} label={checks().label} />
          <span class="flex w-32 justify-end">
            <DiffSize
              added={counted(props.pull.additions)}
              removed={counted(props.pull.deletions)}
            />
          </span>
          <span class="w-20 text-right whitespace-nowrap">
            {ago(props.now - updated(props.pull))}
          </span>
        </>
      }
    >
      <TaskRowLine>
        <WholeText
          whole={props.pull.title}
          render={(rendered) => (
            <TaskTitle
              {...rendered}
              href={props.pull.url}
              target="_blank"
              rel="noreferrer"
            >
              {props.pull.title}
            </TaskTitle>
          )}
        />
      </TaskRowLine>
      <TaskRowNote>
        <PullRequestLink href={props.pull.url}>
          {nameOf(props.pull)} #{props.pull.number}
        </PullRequestLink>
        <span class="text-text-2">{props.pull.why}</span>
        <Show when={props.pull.group === "waiting" ? reviewers() : null}>
          {(names) => (
            <WholeText
              whole={props.pull.asked.join(", ")}
              shortened={props.pull.asked.length > 2}
              render={(rendered) => <span {...rendered}>{names()}</span>}
            />
          )}
        </Show>
        <span class="flex items-center gap-2.5 @2xl/panel:hidden">
          <ChecksDot state={checks().state} label={checks().label} />
          <DiffSize
            added={counted(props.pull.additions)}
            removed={counted(props.pull.deletions)}
          />
          {ago(props.now - updated(props.pull))}
        </span>
      </TaskRowNote>
    </TaskRow>
  );
}
