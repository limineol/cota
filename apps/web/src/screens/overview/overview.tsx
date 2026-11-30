import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { LayoutGrid, List } from "@cota/ui/components/icons";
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
import { PoolCards } from "@cota/ui/components/pool-card";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { Segmented } from "@cota/ui/components/segmented";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Switcher, SwitcherItem } from "@cota/ui/components/switcher";
import { Updated } from "@cota/ui/components/updated";
import type { JSX } from "@solidjs/web";
import { Link, useNavigate, useSearch } from "@tanstack/solid-router";
import { createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { type Hue, poolHues } from "#shared/domain/hues.ts";
import {
  defaultOrder,
  ordered,
  type PoolOrder,
  poolOrders,
} from "#shared/domain/pool-order.ts";
import { ago, span } from "#shared/domain/quantities.ts";
import { Name, useNameOf } from "#shared/names.tsx";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { useQueryClient } from "#shared/query.tsx";
import {
  defaultRange,
  during,
  type Range,
  rangeOptions,
  rangeTitle,
  type Start,
  spanOf,
  startOf,
  thirtyDays,
} from "#shared/range.ts";
import type { SessionsSearch } from "#shared/sessions-search.ts";
import { dayOf, millis, plural, when } from "#shared/words.ts";
import { BreakdownTable } from "./breakdowns.tsx";
import { PoolInFocus } from "./focus.tsx";
import {
  allTimeLabel,
  allTimeOf,
  type Figures,
  FleetSummary,
  FleetSummarySkeleton,
  PoolCardsSkeleton,
  PoolCardView,
  type Sum,
  sumOf,
  usageOf,
} from "./pools.tsx";
import {
  type BreakdownRow,
  startOfToday,
  useBeforeToday,
  useBreakdown,
  useLogNow,
  useOverviewActivity,
  usePoolFigures,
  usePools,
  useSeries,
  useTotals,
} from "./queries.ts";
import { TotalsGrid, TotalsSkeleton, TrafficPanels } from "./traffic.tsx";

type Layout = "grid" | "list";

const layoutKey = "cota-pool-layout";

const storedLayout = (): Layout => {
  try {
    return localStorage.getItem(layoutKey) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
};

const keepLayout = (layout: Layout) => {
  try {
    localStorage.setItem(layoutKey, layout);
  } catch {
    // A browser that refuses storage keeps the choice for this page only.
  }
};

const orderLabels = {
  usage: "Usage",
  name: "Name",
  "all-time": allTimeLabel,
} satisfies Record<PoolOrder, string>;

const orders = poolOrders.map((value) => ({
  value,
  label: orderLabels[value],
}));

/** A link to the overview is the current page only when its query matches whole, not when it is part of the current one. */
const exactly = { exact: true } as const;

const noRows = { rows: [], distinctKeys: 0 };

const rowsByKey = (rows: ReadonlyArray<BreakdownRow> | undefined) =>
  new Map((rows ?? []).map((row) => [row.key, row]));

const sameStart = (a: Start | null, b: Start | null) => a?.key === b?.key;

export function Overview() {
  return (
    <NowProvider>
      <OverviewPage />
    </NowProvider>
  );
}

function OverviewPage() {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const selected = () => search().pool ?? null;
  const range = () => search().range ?? defaultRange;
  const order = () => search().sort ?? defaultOrder;
  const [layout, setLayout] = createSignal<Layout>(storedLayout());
  const queries = useQueryClient();
  const activity = useOverviewActivity();
  const now = useNow();
  const nameOf = useNameOf();
  const layouts: ReadonlyArray<{
    readonly value: Layout;
    readonly label: string;
    readonly icon: JSX.Element;
  }> = [
    { value: "grid", label: "Grid", icon: <LayoutGrid /> },
    { value: "list", label: "List", icon: <List /> },
  ];

  const dayStart = createMemo(() => startOfToday(now()));
  const pools = usePools();
  const figures = usePoolFigures(dayStart);
  const log = useLogNow();
  const first = createMemo(() => log.data?.firstRequestAt);
  const showAllTime = createMemo(() => {
    const at = first();
    return at === undefined || (at !== null && now() - at >= thirtyDays);
  });
  const beforeToday = useBeforeToday(first, dayStart, showAllTime);
  const start = createMemo(() => startOf(range(), first()), {
    equals: sameStart,
  });
  const totals = useTotals(selected, start);
  const series = useSeries(selected, start);
  const allPools = () => selected() === null;
  const projects = useBreakdown("project", selected, start, allPools);
  const models = useBreakdown("model", selected, start, allPools);
  const listedIn = (): Pick<SessionsSearch, "range" | "pool"> => {
    const chosen = selected();
    const shown = range();
    return {
      ...(shown === "7d" ? {} : { range: shown }),
      ...(chosen === null ? {} : { pool: [chosen] }),
    };
  };

  const list = () => pools.data?.pools;
  const hues = createMemo(() =>
    poolHues((list() ?? []).map((pool) => pool.id)),
  );
  const providers = createMemo(
    () => new Map((list() ?? []).map((pool) => [pool.id, pool.provider])),
  );
  const glyph = (pool: string) => {
    const provider = providers().get(pool);
    return provider === undefined ? undefined : glyphOf(provider);
  };
  const hueOf = (pool: string): Hue => hues().get(pool) ?? "neutral";
  const today = createMemo(() => rowsByKey(figures.today.data?.rows));
  const month = createMemo(() => rowsByKey(figures.month.data?.rows));
  const active = createMemo(() => rowsByKey(figures.active.data?.rows));
  const loaded = () =>
    figures.today.data !== undefined &&
    figures.month.data !== undefined &&
    figures.active.data !== undefined;
  const sinceTheLogBegan = (pool: string | null): Sum | undefined => {
    const rowsOf = (answer: { readonly rows: ReadonlyArray<BreakdownRow> }) =>
      pool === null
        ? answer.rows
        : answer.rows.filter((row) => row.key === pool);
    if (first() === undefined) return undefined;
    const monthAnswer = figures.month.data;
    if (!showAllTime()) {
      return monthAnswer === undefined ? undefined : sumOf(rowsOf(monthAnswer));
    }
    const before = beforeToday.data;
    const todayAnswer = figures.today.data;
    return before === undefined || todayAnswer === undefined
      ? undefined
      : sumOf([...rowsOf(before), ...rowsOf(todayAnswer)]);
  };
  const figuresOf = (pool: string): Figures => ({
    today: today().get(pool),
    month: month().get(pool),
    active: active().get(pool),
    loaded: loaded(),
    allTime: sinceTheLogBegan(pool),
  });
  const cards = createMemo(() =>
    ordered(
      (list() ?? []).map((pool) => {
        const figures = figuresOf(pool.id);
        return {
          pool,
          figures,
          id: pool.id,
          name: nameOf("pool", pool.id),
          usage: loaded() ? usageOf(figures) : 0,
          allTime: allTimeOf(figures),
        };
      }),
      order(),
    ),
  );
  const since = () => {
    const at = first();
    return at !== undefined && at !== null && now() - at < thirtyDays
      ? dayOf(at)
      : null;
  };
  const emptyLog = () => first() === null;
  const nothingToRead = () => range() === "all" && emptyLog();
  const from = () =>
    totals.data === undefined ? undefined : millis(totals.data.window.from);
  const compared = () => {
    const at = first();
    const begins = from();
    return (
      range() !== "all" &&
      begins !== undefined &&
      at !== undefined &&
      at !== null &&
      at < begins
    );
  };
  const focused = () => {
    const chosen = selected();
    return chosen === null
      ? undefined
      : list()?.find((pool) => pool.id === chosen);
  };
  const scope = () => {
    const chosen = selected();
    return chosen === null ? "All pools" : nameOf("pool", chosen);
  };

  const failed = () =>
    [
      pools,
      figures.today,
      figures.month,
      figures.active,
      beforeToday,
      log,
    ].find((query) => query.isError && query.data === undefined);
  const refresh = () => queries.invalidateQueries({ queryKey: ["overview"] });
  const chooseLayout = (next: Layout) => {
    keepLayout(next);
    setLayout(next);
  };
  const chooseRange = (next: Range) =>
    navigate({
      search: ({ range: _range, ...rest }) =>
        next === defaultRange ? rest : { ...rest, range: next },
      replace: true,
      resetScroll: false,
    });
  const chooseOrder = (next: PoolOrder) =>
    navigate({
      search: ({ sort: _sort, ...rest }) =>
        next === defaultOrder ? rest : { ...rest, sort: next },
      replace: true,
      resetScroll: false,
    });

  const trafficEmpty = () =>
    emptyLog()
      ? "The request log is empty: no client has sent a request through this hub yet."
      : range() === "all"
        ? `No traffic ${during[range()]}.`
        : `No traffic ${during[range()]}. Try a longer range.`;

  const covered = () => {
    const at = first();
    const moment = now();
    const chosen = range();
    if (chosen === "all") {
      if (at === undefined) return "Loading";
      if (at === null) return "the request log is empty";
      return `the whole request log, since ${when(at, moment)} (${span(moment - at)})`;
    }
    const begins = from();
    if (begins === undefined) return "Loading";
    const window = `${when(begins, moment)} → now`;
    if (compared()) {
      return `${window}, compared with the ${spanOf[chosen]} before`;
    }
    if (at !== undefined && at !== null) {
      return `${window} · the request log begins ${when(at, moment)}`;
    }
    return window;
  };

  const updated = () => {
    const { fetching, poolsUpdatedAt } = activity();
    if (fetching > 0) return "Refreshing…";
    return poolsUpdatedAt > 0 ? `Updated ${ago(now() - poolsUpdatedAt)}` : "";
  };

  return (
    <Page class="@container">
      <section aria-labelledby="pools-title">
        <PageHeader>
          <div>
            <PageTitle id="pools-title">Pools</PageTitle>
            <PageDescription>
              <Show
                when={list()}
                fallback={<Skeleton class="inline-block w-72 align-middle" />}
              >
                {(shown) => (
                  <>
                    {plural(shown().length, "pool")} ·{" "}
                    {shown().filter((pool) => pool.windows.length > 0).length}{" "}
                    with quota windows
                    {log.data === undefined
                      ? null
                      : log.data.sessions > 0
                        ? ` · ${plural(log.data.sessions, "active session")}`
                        : " · nothing running"}
                  </>
                )}
              </Show>
            </PageDescription>
          </div>
          <Updated busy={activity().fetching > 0} onRefresh={refresh}>
            {updated()}
          </Updated>
        </PageHeader>

        <div class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
          <Switcher aria-label="Pool">
            <SwitcherItem
              current={selected() === null}
              render={(rendered) => (
                <Link
                  {...rendered}
                  from="/"
                  to="/"
                  search={({ pool: _pool, ...rest }) => rest}
                  activeOptions={exactly}
                />
              )}
            >
              All pools
            </SwitcherItem>
            <For each={list() ?? []}>
              {(pool) => (
                <SwitcherItem
                  current={selected() === pool.id}
                  render={(rendered) => (
                    <Link
                      {...rendered}
                      from="/"
                      to="/"
                      search={(previous) => ({ ...previous, pool: pool.id })}
                      activeOptions={exactly}
                    />
                  )}
                >
                  <PoolMark
                    hue={hueOf(pool.id)}
                    name={nameOf("pool", pool.id)}
                    glyph={glyphOf(pool.provider)}
                  />
                  <Name kind="pool" value={pool.id} />
                </SwitcherItem>
              )}
            </For>
          </Switcher>
          <Show when={selected() === null}>
            <div class="ml-auto flex shrink-0 items-center gap-2">
              <Segmented
                label="Sort pools by"
                value={order()}
                options={orders}
                onValueChange={chooseOrder}
              />
              <Segmented
                label="Show pools as"
                value={layout()}
                options={layouts}
                onValueChange={chooseLayout}
                iconOnly
              />
            </div>
          </Show>
        </div>

        <Show when={failed()}>
          {(query) => (
            <Problem
              title={
                query() === pools
                  ? "The hub could not read the pools."
                  : "The hub could not read the request log."
              }
              error={query().error}
              onRetry={refresh}
            />
          )}
        </Show>

        <Switch>
          <Match when={focused()}>
            {(pool) => (
              <PoolInFocus
                pool={pool()}
                hue={hueOf(pool().id)}
                figures={figuresOf(pool().id)}
                since={since()}
                first={first()}
                showAllTime={showAllTime()}
              />
            )}
          </Match>
          <Match when={selected() !== null && list() !== undefined}>
            <Empty>
              <EmptyTitle>There is no pool called “{selected()}”.</EmptyTitle>
              <EmptyDescription>
                The hub's configuration has no pool by that id.{" "}
                <Link
                  from="/"
                  to="/"
                  search={({ pool: _pool, ...rest }) => rest}
                >
                  Show all pools
                </Link>
              </EmptyDescription>
            </Empty>
          </Match>
          <Match when={selected() !== null}>
            <Skeleton class="h-96 w-full" />
          </Match>
          <Match when={list()}>
            {(shown) => (
              <>
                <Show
                  when={loaded() ? log.data : undefined}
                  fallback={
                    <FleetSummarySkeleton showAllTime={showAllTime()} />
                  }
                >
                  {(logNow) => (
                    <FleetSummary
                      pools={shown()}
                      today={figures.today.data?.rows ?? []}
                      month={figures.month.data?.rows ?? []}
                      allTime={showAllTime() ? sinceTheLogBegan(null) : null}
                      active={figures.active.data?.rows ?? []}
                      sessions={logNow().sessions}
                      since={since()}
                      first={logNow().firstRequestAt}
                    />
                  )}
                </Show>
                <Show
                  when={shown().length > 0}
                  fallback={
                    <Empty>
                      <EmptyTitle>The hub has no pools.</EmptyTitle>
                      <EmptyDescription>
                        Pools are the subscriptions and keys in the hub's
                        configuration. Add one there and restart the hub.
                      </EmptyDescription>
                    </Empty>
                  }
                >
                  <PoolCards layout={layout()} aria-label="Pools">
                    <For each={cards()} keyed={(card) => card.id}>
                      {(card) => (
                        <PoolCardView
                          pool={card().pool}
                          hue={hueOf(card().id)}
                          figures={card().figures}
                          since={since()}
                          showAllTime={showAllTime()}
                        />
                      )}
                    </For>
                  </PoolCards>
                </Show>
              </>
            )}
          </Match>
          <Match when={!pools.isError}>
            <FleetSummarySkeleton showAllTime={showAllTime()} />
            <PoolCardsSkeleton layout={layout()} />
          </Match>
        </Switch>
      </section>

      <Section
        aria-labelledby="traffic-title"
        stale={
          !nothingToRead() &&
          (totals.isPlaceholderData || series.isPlaceholderData)
        }
      >
        <SectionHeader>
          <div>
            <SectionTitle id="traffic-title">Traffic</SectionTitle>
            <SectionDescription>
              {scope()} · {covered()}
            </SectionDescription>
          </div>
          <Segmented
            label="Time range"
            value={range()}
            options={rangeOptions}
            onValueChange={chooseRange}
          />
        </SectionHeader>
        <Show
          when={!nothingToRead()}
          fallback={
            <Empty>
              <EmptyTitle>The request log is empty.</EmptyTitle>
              <EmptyDescription>
                No client has sent a request through this hub yet. Point a
                client at one of its pools to see its traffic here.
              </EmptyDescription>
            </Empty>
          }
        >
          <Switch fallback={<TotalsSkeleton />}>
            <Match when={totals.isError && totals.data === undefined}>
              <Problem
                title="The hub could not read the request log."
                error={totals.error}
                onRetry={() => totals.refetch()}
              />
            </Match>
            <Match when={totals.data}>
              {(overview) => (
                <TotalsGrid
                  overview={overview()}
                  compared={compared()}
                  links={{
                    sessions: (rendered) => (
                      <Link {...rendered} to="/sessions" search={listedIn()} />
                    ),
                    errors: (rendered) => (
                      <Link {...rendered} to="/errors" search={listedIn()} />
                    ),
                  }}
                />
              )}
            </Match>
          </Switch>
          <TrafficPanels
            overview={totals.data}
            series={series.data}
            hues={hues()}
            glyph={glyph}
            empty={trafficEmpty()}
          />
        </Show>
      </Section>

      <Show when={selected() === null}>
        <Section
          aria-labelledby="breakdowns-title"
          stale={
            !nothingToRead() &&
            (projects.isPlaceholderData || models.isPlaceholderData)
          }
        >
          <SectionHeader>
            <div>
              <SectionTitle id="breakdowns-title">
                Projects and models
              </SectionTitle>
              <SectionDescription>{rangeTitle[range()]}</SectionDescription>
            </div>
          </SectionHeader>
          <div class="grid gap-3.5 @5xl:grid-cols-2">
            <BreakdownTable
              title="Projects"
              kind="project"
              breakdown={nothingToRead() ? noRows : projects.data}
              during={nothingToRead() ? "yet" : during[range()]}
              linkOf={(key) => (rendered) => (
                <Link
                  {...rendered}
                  to="/sessions"
                  search={{ ...listedIn(), project: [key] }}
                />
              )}
            />
            <BreakdownTable
              title="Models"
              kind="model"
              breakdown={nothingToRead() ? noRows : models.data}
              during={nothingToRead() ? "yet" : during[range()]}
              linkOf={(key) => (rendered) => (
                <Link
                  {...rendered}
                  to="/sessions"
                  search={{ ...listedIn(), model: [key] }}
                />
              )}
            />
          </div>
        </Section>
      </Show>
    </Page>
  );
}
