import { Button } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { ChevronLeft, ChevronRight, X } from "@cota/ui/components/icons";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFilters,
  ListPanelFoot,
  ListPanelHead,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import {
  Pager,
  PagerControls,
  PagerCount,
  PagerNote,
  PagerPage,
  PagerStep,
} from "@cota/ui/components/pager";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { SearchField } from "@cota/ui/components/search-field";
import { Segmented } from "@cota/ui/components/segmented";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Table } from "@cota/ui/components/table";
import type { Render } from "@cota/ui/lib/render";
import type { JSX } from "@solidjs/web";
import { Link, useNavigate, useSearch } from "@tanstack/solid-router";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Repeat,
  Show,
  Switch,
} from "solid-js";
import { poolHues } from "#shared/domain/hues.ts";
import { pageOf } from "#shared/domain/pages.ts";
import { exact } from "#shared/domain/snippet.ts";
import { countedIn, ValuesFilter } from "#shared/filter.tsx";
import { rememberList } from "#shared/last-list.ts";
import { useLogBegins } from "#shared/log-begins.ts";
import { useNameOf } from "#shared/names.tsx";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import {
  during,
  type Range,
  rangeOptions,
  rangeTitle,
  startOf,
} from "#shared/range.ts";
import { isUnreadable, unreadable } from "#shared/search-query.ts";
import {
  type Dimension,
  defaultRange,
  dimensions,
  type SessionsSearch,
  type Sort,
} from "#shared/sessions-search.ts";
import { counted, plural, tokensIn } from "#shared/words.ts";
import {
  type Chosen,
  limit,
  loose,
  useFacets,
  usePoolList,
  useSessions,
} from "./queries.ts";
import { SessionItem, SessionSkeleton, SessionsHead } from "./rows.tsx";

const typingPause = 450;

type Outcome = "ok" | "error";

const outcomeName: Record<Outcome, string> = { ok: "OK", error: "Errors" };

const isOutcome = (value: string): value is Outcome =>
  value === "ok" || value === "error";

/** A dimension's name for people, as its filter button says it. */
const dimensionName: Record<Dimension, string> = {
  pool: "Pool",
  project: "Project",
  machine: "Machine",
  client: "Client",
  provider: "Provider",
  model: "Model",
};

type Matching = "exact" | "loose";

const matches: ReadonlyArray<{
  readonly value: Matching;
  readonly label: string;
}> = [
  { value: "exact", label: "Exact" },
  { value: "loose", label: "Loose" },
];

const skeletonRows = 8;

const listOf = (parts: ReadonlyArray<string>) =>
  parts.length < 2
    ? parts.join("")
    : `${parts.slice(0, -1).join(", ")} or ${parts.at(-1)}`;

function SearchBox(props: {
  readonly q: string | null;
  readonly onSearch: (q: string) => void;
  readonly end: JSX.Element;
}) {
  const [typed, setTyped] = createSignal<string>((previous) => {
    const q = props.q ?? "";
    return previous !== undefined && previous.trim() === q ? previous : q;
  });
  createEffect(
    () => ({ wanted: typed().trim(), q: props.q ?? "" }),
    (asked) => {
      if (asked.wanted === asked.q) return;
      const timer = setTimeout(() => props.onSearch(asked.wanted), typingPause);
      return () => clearTimeout(timer);
    },
  );
  return (
    <SearchField
      aria-label="Search the sessions"
      placeholder="Search prompts, replies and tool output"
      value={typed()}
      onInput={(event) => setTyped(event.currentTarget.value)}
      onSubmit={() => props.onSearch(typed().trim())}
      end={props.end}
      class="w-full @2xl/panel:w-80 @5xl/panel:w-96"
    />
  );
}

export function Sessions() {
  return (
    <NowProvider>
      <SessionsPage />
    </NowProvider>
  );
}

function SessionsPage() {
  const search = useSearch({ from: "/sessions" });
  const navigate = useNavigate({ from: "/sessions" });
  const now = useNow();
  const nameOf = useNameOf();
  createEffect(search, (shownSearch) => rememberList(shownSearch));

  const range = (): Range => search().range ?? defaultRange;
  const q = () => search().q ?? null;
  const isLoose = () => q() !== null && search().match === "loose";
  const outcome = () => search().outcome ?? null;
  const sort = (): Sort => search().sort ?? "recent";
  const page = () => search().page ?? 1;
  const chosen = createMemo(
    (): Chosen => ({
      pool: search().pool ?? [],
      project: search().project ?? [],
      machine: search().machine ?? [],
      client: search().client ?? [],
      provider: search().provider ?? [],
      model: search().model ?? [],
    }),
  );
  const outcomeChosen = () => {
    const shownOutcome = outcome();
    return shownOutcome === null ? [] : [shownOutcome];
  };
  const filtered = () =>
    dimensions.some((dimension) => chosen()[dimension].length > 0) ||
    outcome() !== null;

  const log = useLogBegins(() => range() === "all");
  const first = () => (range() === "all" ? log.data : undefined);
  const start = createMemo(() => startOf(range(), first()));
  const emptyLog = () => range() === "all" && first() === null;
  const list = useSessions(
    () => ({
      chosen: chosen(),
      outcome: outcome(),
      q: q(),
      loose: isLoose(),
      sort: sort(),
      page: page(),
    }),
    start,
  );
  const facets = useFacets(
    () => ({ chosen: chosen(), outcome: outcome() }),
    start,
  );
  const pools = usePoolList();

  const hues = createMemo(() =>
    poolHues((pools.data?.pools ?? []).map((pool) => pool.id)),
  );
  const providers = createMemo(
    () =>
      new Map(
        (pools.data?.pools ?? []).map((pool) => [pool.id, pool.provider]),
      ),
  );
  const markOf = (pool: string) => {
    const provider = providers().get(pool);
    return (
      <PoolMark
        hue={hues().get(pool) ?? "neutral"}
        name={nameOf("pool", pool)}
        glyph={provider === undefined ? undefined : glyphOf(provider)}
      />
    );
  };
  const valueName = (dimension: Dimension) => (value: string) =>
    dimension === "provider" ? value : nameOf(dimension, value);

  const choose = (change: (previous: SessionsSearch) => SessionsSearch) =>
    navigate({
      search: (previous) => {
        const { page: _page, ...rest } = change(previous);
        return rest;
      },
      replace: true,
      resetScroll: false,
    });
  const toggle = (dimension: Dimension, value: string, on: boolean) =>
    choose((previous) => {
      const { [dimension]: values = [], ...rest } = previous;
      const kept = values.filter((each) => each !== value);
      const next = on ? [...kept, value] : kept;
      return next.length === 0 ? rest : { ...rest, [dimension]: next };
    });
  const reset = () =>
    choose(
      ({
        pool: _pool,
        project: _project,
        machine: _machine,
        client: _client,
        provider: _provider,
        model: _model,
        outcome: _outcome,
        ...rest
      }) => rest,
    );
  const searchFor = (next: string) =>
    choose(({ q: _q, match, ...rest }) =>
      next === ""
        ? rest
        : {
            ...rest,
            q: next,
            ...(match === undefined ? {} : { match }),
          },
    );
  const chooseMatch = (next: Matching) =>
    choose(({ match: _match, ...rest }) =>
      next === "exact" ? rest : { ...rest, match: next },
    );
  const chooseRange = (next: Range) =>
    choose(({ range: _range, ...rest }) =>
      next === defaultRange ? rest : { ...rest, range: next },
    );
  const chooseOutcome = (value: string, on: boolean) =>
    choose(({ outcome: _outcome, ...rest }) =>
      on && isOutcome(value) ? { ...rest, outcome: value } : rest,
    );

  const shown = createMemo(() => {
    const answer = list.data;
    return answer === undefined
      ? undefined
      : pageOf(page(), answer.total, limit);
  });
  const tolerance = () => (isLoose() ? loose : exact);
  const failed = () => list.isError && list.data === undefined;
  const refused = () => failed() && isUnreadable(list.error, q());
  const facetsFailed = () => facets.isError && facets.data === undefined;
  const peak = createMemo(() =>
    Math.max(
      1,
      ...(list.data?.sessions ?? []).map((row) => tokensIn(row.usage)),
    ),
  );

  const description = () => {
    const answer = list.data;
    if (emptyLog()) return "The request log is empty";
    if (answer === undefined) {
      return failed() ? (
        rangeTitle[range()]
      ) : (
        <Skeleton class="inline-block w-64 align-middle" />
      );
    }
    return (
      <>
        {plural(answer.total, "session")} {during[range()]}
        <Show when={q()}>{(asked) => <> mentioning “{asked()}”</>}</Show>
      </>
    );
  };

  const nothingTitle = () => {
    const asked = q();
    if (asked !== null) return `Nothing mentions “${asked}”.`;
    return filtered()
      ? "No sessions match."
      : `No sessions ${during[range()]}.`;
  };
  const nothingHint = () => {
    const tries = [
      ...(range() === "all" ? [] : ["a longer range"]),
      ...(filtered() ? ["fewer filters"] : []),
      ...(q() !== null && !isLoose()
        ? [
            "Loose, which also finds words that begin with these or are spelt nearly so",
          ]
        : []),
    ];
    if (tries.length > 0) return `Try ${listOf(tries)}.`;
    return q() !== null
      ? "Try other words."
      : "No client has sent a request through this hub in this range.";
  };

  const pageLink =
    (to: number): Render<HTMLAnchorElement> =>
    (rendered) => (
      <Link
        {...rendered}
        from="/sessions"
        to="/sessions"
        search={({ page: _page, ...rest }) =>
          to === 1 ? rest : { ...rest, page: to }
        }
      />
    );
  const sortLink =
    (by: Sort): Render<HTMLButtonElement> =>
    (rendered) => (
      <Link
        class={rendered.class}
        from="/sessions"
        to="/sessions"
        search={({ page: _page, sort: _sort, ...rest }) =>
          by === "recent" ? rest : { ...rest, sort: by }
        }
        replace
        resetScroll={false}
      >
        {rendered.children}
      </Link>
    );

  const foot = createMemo(() => {
    const answer = list.data;
    const pages = shown();
    return answer !== undefined &&
      pages !== undefined &&
      answer.sessions.length > 0
      ? { answer, shown: pages }
      : undefined;
  });

  return (
    <Page class="@container">
      <PageHeader>
        <div>
          <PageTitle>Sessions</PageTitle>
          <PageDescription>{description()}</PageDescription>
        </div>
        <Segmented
          label="Time range"
          size="sm"
          value={range()}
          options={rangeOptions}
          onValueChange={chooseRange}
        />
      </PageHeader>

      <ListPanel aria-label="The sessions found">
        <ListPanelHead>
          <SearchBox
            q={q()}
            onSearch={searchFor}
            end={
              q() === null ? null : (
                <Segmented
                  label="How the search matches words"
                  size="xs"
                  value={isLoose() ? "loose" : "exact"}
                  options={matches}
                  onValueChange={chooseMatch}
                />
              )
            }
          />
          <ListPanelFilters
            end={
              filtered() ? (
                <Button variant="ghost" size="sm" onClick={reset}>
                  Reset <X aria-hidden="true" />
                </Button>
              ) : null
            }
          >
            <For each={dimensions}>
              {(dimension) => (
                <ValuesFilter
                  label={dimensionName[dimension]}
                  values={emptyLog() ? [] : facets.data?.[dimension]}
                  failed={facetsFailed()}
                  chosen={chosen()[dimension]}
                  nameOf={valueName(dimension)}
                  markOf={dimension === "pool" ? markOf : undefined}
                  onToggle={(value, on) => toggle(dimension, value, on)}
                  note={countedIn}
                />
              )}
            </For>
            <ValuesFilter
              label="Outcome"
              values={
                emptyLog()
                  ? []
                  : facets.data?.outcome.filter((each) => isOutcome(each.value))
              }
              failed={facetsFailed()}
              chosen={outcomeChosen()}
              nameOf={(value) =>
                isOutcome(value) ? outcomeName[value] : value
              }
              onToggle={chooseOutcome}
              note={countedIn}
            />
          </ListPanelFilters>
          <Show when={facetsFailed()}>
            <div role="alert" class="flex items-center gap-2">
              <Note>The hub could not read the filters.</Note>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => facets.refetch()}
              >
                Try again
              </Button>
            </div>
          </Show>
        </ListPanelHead>

        <ListPanelBody stale={list.isPlaceholderData}>
          <Switch
            fallback={
              <Table aria-label="Sessions">
                <SessionsHead sort={sort()} sortLink={sortLink} />
                <For each={list.data?.sessions ?? []} keyed={(row) => row.id}>
                  {(row) => (
                    <SessionItem
                      row={row()}
                      now={now()}
                      q={q()}
                      tolerance={tolerance()}
                      peak={peak()}
                      markOf={markOf}
                    />
                  )}
                </For>
              </Table>
            }
          >
            <Match when={refused()}>
              <Empty role="alert">
                <EmptyTitle>The hub cannot run this search.</EmptyTitle>
                <EmptyDescription>
                  <Show when={q()}>
                    {(asked) => <>{unreadable(asked())}</>}
                  </Show>
                </EmptyDescription>
              </Empty>
            </Match>
            <Match when={failed()}>
              <Problem
                inside
                title="The hub could not read the sessions."
                error={list.error}
                onRetry={() => list.refetch()}
              />
            </Match>
            <Match when={emptyLog()}>
              <Empty>
                <EmptyTitle>The request log is empty.</EmptyTitle>
                <EmptyDescription>
                  No client has sent a request through this hub yet. Point a
                  client at one of its pools to see its sessions here.
                </EmptyDescription>
              </Empty>
            </Match>
            <Match when={list.data === undefined}>
              <Table aria-label="Sessions loading">
                <SessionsHead sort={sort()} sortLink={sortLink} />
                <Repeat count={skeletonRows}>
                  {() => <SessionSkeleton />}
                </Repeat>
              </Table>
            </Match>
            <Match when={list.data?.total === 0}>
              <Empty>
                <EmptyTitle>{nothingTitle()}</EmptyTitle>
                <EmptyDescription>{nothingHint()}</EmptyDescription>
              </Empty>
            </Match>
            <Match
              when={list.data?.sessions.length === 0 ? shown() : undefined}
            >
              {(pages) => (
                <Empty>
                  <EmptyTitle>There is no page {counted(page())}.</EmptyTitle>
                  <EmptyDescription>
                    The list has {plural(pages().pages, "page")} now.{" "}
                    <Link
                      from="/sessions"
                      to="/sessions"
                      search={({ page: _page, ...rest }) =>
                        pages().reachable === 1
                          ? rest
                          : { ...rest, page: pages().reachable }
                      }
                    >
                      Go to the last page
                    </Link>
                  </EmptyDescription>
                </Empty>
              )}
            </Match>
          </Switch>
        </ListPanelBody>

        <Show when={foot()}>
          {(shownFoot) => (
            <ListPanelFoot>
              <Pager aria-label="Pages">
                <PagerCount>
                  <Show
                    when={shownFoot().shown.pages > 1}
                    fallback={plural(shownFoot().answer.total, "session")}
                  >
                    {counted(shownFoot().shown.first)}–
                    {counted(shownFoot().shown.last)} of{" "}
                    {counted(shownFoot().answer.total)}
                  </Show>
                </PagerCount>
                <Show when={shownFoot().shown.pages > 1}>
                  <PagerControls>
                    <PagerPage>
                      Page {counted(shownFoot().shown.page)} of{" "}
                      {counted(shownFoot().shown.pages)}
                    </PagerPage>
                    <PagerStep
                      disabled={shownFoot().shown.page === 1}
                      render={pageLink(shownFoot().shown.page - 1)}
                    >
                      <ChevronLeft /> Newer
                    </PagerStep>
                    <PagerStep
                      disabled={
                        shownFoot().shown.page >= shownFoot().shown.reachable
                      }
                      render={pageLink(shownFoot().shown.page + 1)}
                    >
                      Older <ChevronRight />
                    </PagerStep>
                  </PagerControls>
                </Show>
                <Show
                  when={
                    shownFoot().shown.page === shownFoot().shown.reachable &&
                    shownFoot().shown.reachable < shownFoot().shown.pages
                  }
                >
                  <PagerNote>
                    The hub lists the first{" "}
                    {plural(shownFoot().shown.last, "session")}. Narrow the
                    range or the filters to see the rest.
                  </PagerNote>
                </Show>
              </Pager>
            </ListPanelFoot>
          )}
        </Show>
      </ListPanel>
    </Page>
  );
}
