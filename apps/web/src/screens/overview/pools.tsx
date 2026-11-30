import { Badge } from "@cota/ui/components/badge";
import { BlockMeter } from "@cota/ui/components/block-meter";
import {
  PoolCard,
  PoolCardFigure,
  PoolCardFoot,
  PoolCardHead,
  PoolCardName,
  PoolCardNote,
  PoolCardState,
  PoolCards,
  PoolCardWindows,
} from "@cota/ui/components/pool-card";
import { PoolMark } from "@cota/ui/components/pool-mark";
import {
  Pace,
  QuotaWindow,
  QuotaWindowFoot,
  QuotaWindowHead,
  QuotaWindowLabel,
  QuotaWindowReset,
  QuotaWindowUsed,
} from "@cota/ui/components/quota-window";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  Stat,
  StatLabel,
  StatMeta,
  StatNote,
  StatUnit,
  StatValue,
} from "@cota/ui/components/stat";
import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { createMemo, For, Match, Repeat, Show, Switch } from "solid-js";
import type { Hue } from "#shared/domain/hues.ts";
import { meter } from "#shared/domain/meter.ts";
import { ago, share, span, tokens } from "#shared/domain/quantities.ts";
import { Name, useNameOf } from "#shared/names.tsx";
import { useNow } from "#shared/now.tsx";
import { glyphOf } from "#shared/providers.tsx";
import {
  costText,
  dayOf,
  dollarsOf,
  inputIn,
  millis,
  plural,
  tokensIn,
  when,
} from "#shared/words.ts";
import type { BreakdownRow, Pool, QuotaWindow as Window } from "./queries.ts";
import { CardReportedThrough } from "./reported.tsx";
import { kindName, noWindows, paceOf, usedText, windowName } from "./words.ts";

const cardWindows = 3;

/** One pool's traffic in each window the cards show; a pool absent from a window had no traffic in it. */
export interface Figures {
  readonly today: BreakdownRow | undefined;
  readonly month: BreakdownRow | undefined;
  readonly active: BreakdownRow | undefined;
  /** Whether the windows' answers have arrived. */
  readonly loaded: boolean;
  /** Its traffic since the request log began, until read `undefined`. */
  readonly allTime: Sum | undefined;
}

/** One quota window: its name, how much is used, the countdown to its reset, and its block meter. */
export function WindowLine(props: {
  readonly window: Window;
  readonly pool: string;
  readonly hue: Hue;
  readonly detailed: boolean;
}) {
  const now = useNow();
  const nameOf = useNameOf();
  const name = () => windowName(props.window);
  const pace = createMemo(() => paceOf(props.window, now()));
  const meterOf = createMemo(() =>
    meter({
      usedPercent: props.window.usedPercent,
      elapsed: props.window.standing?.elapsed ?? null,
    }),
  );
  const resetsAt = () =>
    props.window.resetsAt === null ? null : millis(props.window.resetsAt);
  const used = () => usedText(props.window);
  const resetTitle = () => {
    const at = resetsAt();
    return at === null ? undefined : `Resets ${when(at, now())}`;
  };
  const resetText = () => {
    const at = resetsAt();
    return at === null ? "Not started" : `Resets in ${span(at - now())}`;
  };
  const valueText = () => {
    const reading = pace();
    return reading === null ? used() : `${used()}, ${reading.text}`;
  };
  return (
    <QuotaWindow size={props.detailed ? "detail" : "card"}>
      <QuotaWindowHead>
        <QuotaWindowLabel>{name()}</QuotaWindowLabel>
        <QuotaWindowUsed>{used()}</QuotaWindowUsed>
        <QuotaWindowReset title={resetTitle()}>{resetText()}</QuotaWindowReset>
      </QuotaWindowHead>
      <BlockMeter
        blocks={meterOf().blocks}
        pace={meterOf().pace}
        severity={meterOf().severity}
        hue={props.hue}
        size={props.detailed ? "detail" : "card"}
        label={`${nameOf("pool", props.pool)}, ${name()} window`}
        valueText={valueText()}
      />
      <Show when={props.detailed && (pace() !== null || resetsAt() !== null)}>
        <QuotaWindowFoot>
          <Show when={pace()}>
            {(reading) => <Pace tone={reading().tone}>{reading().text}</Pace>}
          </Show>
          <Show when={resetsAt()}>
            {(at) => <span>Resets {when(at(), now())}</span>}
          </Show>
        </QuotaWindowFoot>
      </Show>
    </QuotaWindow>
  );
}

/** Whether the pool is busy now, else when it was last asked anything. */
export function LiveState(props: {
  readonly figures: Figures;
  readonly since: string | null;
}) {
  const now = useNow();
  const sessions = () => props.figures.active?.sessions ?? 0;
  return (
    <Switch
      fallback={
        <span>
          {props.since === null
            ? "No requests in 30 days"
            : `No requests since ${props.since}`}
        </span>
      }
    >
      <Match when={!props.figures.loaded}>
        <Skeleton class="w-28" />
      </Match>
      <Match when={sessions() > 0}>
        <Badge
          variant="live"
          title="Sessions with a request in the last 15 minutes"
        >
          {plural(sessions(), "active session")}
        </Badge>
      </Match>
      <Match when={props.figures.month}>
        {(month) => (
          <span>Last request {ago(now() - millis(month().lastAt))}</span>
        )}
      </Match>
    </Switch>
  );
}

/** A pool's usage as the cards are ordered by it: its tokens over the last 30 days, every class summed, none without traffic. */
export const usageOf = (figures: Figures): number =>
  figures.month === undefined ? 0 : tokensIn(figures.month.usage);

/** A pool's usage since the request log began, as the cards are ordered by it; none until it is read. */
export const allTimeOf = (figures: Figures): number =>
  figures.allTime?.tokens ?? 0;

function SumFigure(props: { readonly sum: Sum }) {
  return (
    <>
      <strong>{tokens(props.sum.tokens)}</strong>
      {costText(props.sum.dollars, props.sum.unpriced)}
    </>
  );
}

const rowSum = (row: BreakdownRow | undefined) =>
  sumOf(row === undefined ? [] : [row]);

/** A pool in the All view: its state, up to three windows and its traffic. It opens the pool. */
export function PoolCardView(props: {
  readonly pool: Pool;
  readonly hue: Hue;
  readonly figures: Figures;
  readonly since: string | null;
  /** Whether the figure since the request log began stands apart from the 30 days', which it is not while the log is younger. */
  readonly showAllTime: boolean;
}) {
  const hidden = () => props.pool.windows.length - cardWindows;
  const observed = () => props.pool.kind === "observed";
  const none = () =>
    props.pool.windows.length === 0 && !observed()
      ? noWindows(props.pool)
      : null;
  return (
    <PoolCard
      render={(rendered) => (
        <Link
          {...rendered}
          from="/"
          to="/"
          search={(previous) => ({ ...previous, pool: props.pool.id })}
        />
      )}
      idle={props.figures.loaded && props.figures.month === undefined}
    >
      <PoolCardHead>
        <PoolMark
          hue={props.hue}
          name={props.pool.id}
          glyph={glyphOf(props.pool.provider)}
          size="md"
        />
        <PoolCardName>
          <Name kind="pool" value={props.pool.id} />
        </PoolCardName>
        <Badge>{props.pool.plan ?? kindName[props.pool.kind]}</Badge>
        <PoolCardState>
          <LiveState figures={props.figures} since={props.since} />
        </PoolCardState>
      </PoolCardHead>
      <PoolCardWindows>
        <For each={props.pool.windows.slice(0, cardWindows)}>
          {(window) => (
            <WindowLine
              window={window}
              pool={props.pool.id}
              hue={props.hue}
              detailed={false}
            />
          )}
        </For>
        <Show when={observed()}>
          <CardReportedThrough pool={props.pool} />
        </Show>
        <Show when={none()}>
          {(reason) => (
            <PoolCardNote title={reason().long}>{reason().short}</PoolCardNote>
          )}
        </Show>
        <Show when={hidden() > 0}>
          <PoolCardNote>+{plural(hidden(), "more window")}</PoolCardNote>
        </Show>
      </PoolCardWindows>
      <PoolCardFoot>
        <PoolCardFigure label="Today">
          {props.figures.loaded ? (
            <SumFigure sum={rowSum(props.figures.today)} />
          ) : (
            <Skeleton class="mt-1 w-24" />
          )}
        </PoolCardFigure>
        <PoolCardFigure
          label={props.since === null ? "Last 30 days" : `Since ${props.since}`}
        >
          {props.figures.loaded ? (
            <SumFigure sum={rowSum(props.figures.month)} />
          ) : (
            <Skeleton class="mt-1 w-24" />
          )}
        </PoolCardFigure>
        <Show when={props.showAllTime}>
          <PoolCardFigure label={allTimeLabel}>
            <Show
              when={props.figures.allTime}
              fallback={<Skeleton class="mt-1 w-24" />}
            >
              {(sum) => <SumFigure sum={sum()} />}
            </Show>
          </PoolCardFigure>
        </Show>
      </PoolCardFoot>
    </PoolCard>
  );
}

export function PoolCardsSkeleton(props: { readonly layout: "grid" | "list" }) {
  return (
    <PoolCards layout={props.layout} aria-label="Pools" aria-busy="true">
      <Repeat count={6}>
        {() => (
          <PoolCard
            render={(rendered) => (
              <div aria-hidden="true" class={rendered.class}>
                {rendered.children}
              </div>
            )}
          >
            <Skeleton class="h-4 w-40" />
            <Skeleton class="h-14 w-full" />
            <Skeleton class="w-3/4" />
          </PoolCard>
        )}
      </Repeat>
    </PoolCards>
  );
}

export interface Sum {
  readonly requests: number;
  readonly tokens: number;
  readonly input: number;
  readonly cacheRead: number;
  readonly dollars: number;
  readonly unpriced: number;
}

export const sumOf = (rows: ReadonlyArray<BreakdownRow>): Sum =>
  rows.reduce<Sum>(
    (sum, row) => ({
      requests: sum.requests + row.requests,
      tokens: sum.tokens + tokensIn(row.usage),
      input: sum.input + inputIn(row.usage),
      cacheRead: sum.cacheRead + row.usage.cacheRead,
      dollars: sum.dollars + dollarsOf(row.costUsd),
      unpriced: sum.unpriced + row.unpricedRequests,
    }),
    { requests: 0, tokens: 0, input: 0, cacheRead: 0, dollars: 0, unpriced: 0 },
  );

/** A window's traffic as a large figure: its tokens, then its cost, requests and the share read from cache. */
export function UsageFigure(props: {
  readonly label: string;
  readonly sum: Sum;
  readonly size: "lg" | "xl";
  readonly variant: "panel" | "plain";
  readonly note?: string | undefined;
}) {
  return (
    <Stat variant={props.variant}>
      <StatLabel>{props.label}</StatLabel>
      <StatValue size={props.size}>
        {tokens(props.sum.tokens)}
        <StatUnit>tokens</StatUnit>
      </StatValue>
      <StatMeta>
        <strong>{costText(props.sum.dollars, props.sum.unpriced)}</strong> ·{" "}
        {plural(props.sum.requests, "request")}
        {props.sum.input > 0
          ? ` · ${share(props.sum.cacheRead / props.sum.input)} from cache`
          : ""}
      </StatMeta>
      <Show when={props.note}>{(note) => <StatNote>{note()}</StatNote>}</Show>
    </Stat>
  );
}

/** What the figure since the request log began is called, on its card and as the order of the cards. */
export const allTimeLabel = "All time";

/**
 * What the 30-day figure's note says: that it is all from today, rather than
 * show one figure twice unexplained, or else, while the request log is younger
 * than 30 days (`since` its first day), that it is the whole log.
 */
export const monthNote = (today: Sum, month: Sum, since: string | null) =>
  month.requests > 0 && month.requests === today.requests
    ? "All of it from today"
    : since === null
      ? undefined
      : "The whole request log";

/** Since when the figure of the whole request log counts, from its first request's day. */
export const allTimeNote = (first: number) =>
  `The whole request log, since ${dayOf(first)}`;

interface NextReset {
  readonly pool: string;
  readonly window: Window;
  readonly at: number;
}

const soonestReset = (
  pools: ReadonlyArray<Pool>,
  now: number,
): NextReset | null => {
  let best: NextReset | null = null;
  for (const pool of pools) {
    for (const window of pool.windows) {
      if (window.resetsAt === null) continue;
      const at = millis(window.resetsAt);
      if (at > now && (best === null || at < best.at)) {
        best = { pool: pool.id, window, at };
      }
    }
  }
  return best;
};

const summaryGrid = {
  three: "mb-3 grid grid-cols-2 gap-2.5 @3xl:grid-cols-3 wide:gap-3",
  four: "mb-3 grid grid-cols-2 gap-2.5 @5xl:grid-cols-4 wide:gap-3",
} as const;

/** Every pool together: today, the last 30 days, since the request log began when that is longer, and now. */
export function FleetSummary(props: {
  readonly pools: ReadonlyArray<Pool>;
  readonly today: ReadonlyArray<BreakdownRow>;
  readonly month: ReadonlyArray<BreakdownRow>;
  /** Every pool's traffic since the request log began, until read `undefined`, or `null` while it is the 30 days'. */
  readonly allTime: Sum | null | undefined;
  readonly active: ReadonlyArray<BreakdownRow>;
  readonly sessions: number;
  readonly since: string | null;
  readonly first: number | null;
}) {
  const now = useNow();
  const daySum = createMemo(() => sumOf(props.today));
  const monthSum = createMemo(() => sumOf(props.month));
  const busy = () => props.active.filter((row) => row.sessions > 0).length;
  const next = () => soonestReset(props.pools, now());
  const cards = () => (props.allTime === null ? "three" : "four");
  return (
    <div class={summaryGrid[cards()]}>
      <UsageFigure label="Today" sum={daySum()} size="lg" variant="panel" />
      <UsageFigure
        label={props.since === null ? "Last 30 days" : `Since ${props.since}`}
        sum={monthSum()}
        size="lg"
        variant="panel"
        note={monthNote(daySum(), monthSum(), props.since)}
      />
      <Show when={props.allTime !== null}>
        <Show when={props.allTime} fallback={<UsageFigureSkeleton />}>
          {(allTime) => (
            <UsageFigure
              label={allTimeLabel}
              sum={allTime()}
              size="lg"
              variant="panel"
              note={props.first === null ? undefined : allTimeNote(props.first)}
            />
          )}
        </Show>
      </Show>
      <NowStat wide={cards() === "three"}>
        <StatLabel>Now</StatLabel>
        <StatValue size="lg">
          {props.sessions}
          <StatUnit>
            {props.sessions === 1 ? "active session" : "active sessions"}
          </StatUnit>
        </StatValue>
        <StatMeta>
          {busy() > 0 ? `${plural(busy(), "pool")} busy` : "Nothing running"}
          <Show when={next()}>
            {(reset) => (
              <>
                {" · "}next reset{" "}
                <strong>
                  <Name kind="pool" value={reset().pool} />
                </strong>{" "}
                {windowName(reset().window)} in{" "}
                <strong>{span(reset().at - now())}</strong>
              </>
            )}
          </Show>
        </StatMeta>
      </NowStat>
    </div>
  );
}

/** The Now card, across both columns of a phone's summary when it is the third of three. */
function NowStat(props: {
  readonly wide: boolean;
  readonly children: JSX.Element;
}) {
  return (
    <Stat
      variant="panel"
      class={props.wide ? "col-span-2 @3xl:col-span-1" : undefined}
    >
      {props.children}
    </Stat>
  );
}

function SkeletonLines() {
  return (
    <>
      <Skeleton class="w-20" />
      <Skeleton class="h-7 w-36" />
      <Skeleton class="w-44" />
    </>
  );
}

function UsageFigureSkeleton() {
  return (
    <Stat variant="panel" aria-hidden="true">
      <SkeletonLines />
    </Stat>
  );
}

/** The summary while it is read, with as many cards as it will have when that is known. */
export function FleetSummarySkeleton(props: { readonly showAllTime: boolean }) {
  return (
    <div
      aria-hidden="true"
      class={summaryGrid[props.showAllTime ? "four" : "three"]}
    >
      <UsageFigureSkeleton />
      <UsageFigureSkeleton />
      <Show when={props.showAllTime}>
        <UsageFigureSkeleton />
      </Show>
      <NowStat wide={!props.showAllTime}>
        <SkeletonLines />
      </NowStat>
    </div>
  );
}
