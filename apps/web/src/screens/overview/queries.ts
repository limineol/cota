import { notifyManager } from "@tanstack/query-core";
import { Clock, DateTime, Effect, Option } from "effect";
import { type Accessor, createSignal, onSettled } from "solid-js";
import { type Client, useApiQuery } from "#shared/api.ts";
import { useQueryClient } from "#shared/query.tsx";
import { fifteenMinutes, type Start, thirtyDays } from "#shared/range.ts";

const thirtySeconds = 30_000;

const fiveMinutes = 5 * 60_000;

const instant = (milliseconds: number) => DateTime.makeUnsafe(milliseconds);

/** The viewer's time zone, which the series' buckets follow; UTC when the browser names none the hub would know. */
export const viewerZone = DateTime.zoneMakeNamed(
  Intl.DateTimeFormat().resolvedOptions().timeZone,
).pipe(Option.getOrElse(() => DateTime.zoneMakeNamedUnsafe("UTC")));

/** The start of the viewer's day that holds `now`. */
export const startOfToday = (now: number) =>
  DateTime.makeZonedUnsafe(now, { timeZone: viewerZone }).pipe(
    DateTime.startOf("day"),
    DateTime.toEpochMillis,
  );

const selection = (pool: string | null) =>
  pool === null ? {} : { pool: [pool] };

const listPools = (client: Client) => client.pools.list();

const breakdownSince =
  (
    since: (now: number) => number,
    by: "pool" | "project" | "model",
    pool: string | null,
    limit: number,
  ) =>
  (client: Client) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      return yield* client.traffic.breakdown({
        query: {
          from: instant(since(now)),
          to: instant(now),
          by,
          limit,
          ...selection(pool),
        },
      });
    });

export type Pools = Effect.Success<ReturnType<typeof listPools>>["pools"];
export type Pool = Pools[number];
export type QuotaWindow = Pool["windows"][number];
export type Breakdown = Effect.Success<
  ReturnType<ReturnType<typeof breakdownSince>>
>;
export type BreakdownRow = Breakdown["rows"][number];

const overviewKey = ["overview"];

const poolsKey = ["overview", "pools"];

/** Every pool of the configuration with its quota windows. */
export const usePools = () =>
  useApiQuery(() => ({
    key: poolsKey,
    call: listPools,
    refetchInterval: thirtySeconds,
  }));

/** How many of the overview's reads are under way, and when the pools were last answered (0 until they are). */
export const useOverviewActivity = () => {
  const queries = useQueryClient();
  const read = () => ({
    fetching: queries.isFetching({ queryKey: overviewKey }),
    poolsUpdatedAt: queries.getQueryState(poolsKey)?.dataUpdatedAt ?? 0,
  });
  const [activity, setActivity] = createSignal(read());
  onSettled(() =>
    queries
      .getQueryCache()
      .subscribe(notifyManager.batchCalls(() => setActivity(read()))),
  );
  return activity;
};

/** Each pool's traffic today in the viewer's zone (from `today`, its start), over the last 30 days, and in the last 15 minutes. */
export const usePoolFigures = (today: Accessor<number>) => {
  const sinceToday = useApiQuery(() => {
    const start = today();
    return {
      key: ["overview", "by-pool", "today", start],
      call: breakdownSince(() => start, "pool", null, 500),
      refetchInterval: thirtySeconds,
    };
  });
  const month = useApiQuery(() => ({
    key: ["overview", "by-pool", "30d"],
    call: breakdownSince((now) => now - thirtyDays, "pool", null, 500),
    refetchInterval: thirtySeconds,
  }));
  const active = useApiQuery(() => ({
    key: ["overview", "by-pool", "15m"],
    call: breakdownSince((now) => now - fifteenMinutes, "pool", null, 500),
    refetchInterval: thirtySeconds,
  }));
  return { today: sinceToday, month, active };
};

/**
 * Each pool's traffic from when the request log begins (`first`) to the start
 * of today, which with today's makes its traffic since the log began. It reads
 * the whole log but changes only when an older request is added, so it is read
 * every five minutes, and only while the log is older than the 30 days.
 */
export const useBeforeToday = (
  first: Accessor<number | null | undefined>,
  today: Accessor<number>,
  enabled: Accessor<boolean>,
) =>
  useApiQuery(() => {
    const from = first();
    const to = today();
    return {
      key: ["overview", "by-pool", "before-today", from ?? null, to],
      call:
        from === null || from === undefined
          ? null
          : (client: Client) =>
              client.traffic.breakdown({
                query: {
                  from: instant(from),
                  to: instant(to),
                  by: "pool",
                  limit: 500,
                },
              }),
      refetchInterval: fiveMinutes,
      enabled: enabled(),
    };
  });

/** The distinct sessions of every pool together in the last 15 minutes, and when the request log begins. */
export const useLogNow = () =>
  useApiQuery(() => ({
    key: ["overview", "active"],
    call: (client: Client) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const answer = yield* client.traffic.overview({
          query: { from: instant(now - fifteenMinutes), to: instant(now) },
        });
        return {
          sessions: answer.totals.sessions,
          firstRequestAt:
            answer.firstRequestAt === null
              ? null
              : DateTime.toEpochMillis(answer.firstRequestAt),
        };
      }),
    refetchInterval: thirtySeconds,
  }));

/** The range's totals beside the window before it, for the pool chosen or all of them. */
export const useTotals = (
  pool: Accessor<string | null>,
  start: Accessor<Start | null>,
) =>
  useApiQuery(() => {
    const chosen = pool();
    const from = start();
    return {
      key: ["overview", "totals", chosen, from?.key ?? null],
      call:
        from === null
          ? null
          : (client: Client) =>
              Effect.gen(function* () {
                const now = yield* Clock.currentTimeMillis;
                return yield* client.traffic.overview({
                  query: {
                    from: instant(from.at(now)),
                    to: instant(now),
                    ...selection(chosen),
                  },
                });
              }),
      refetchInterval: thirtySeconds,
      keepPrevious: true,
    };
  });

/** The range's traffic over time, by pool, in buckets of the viewer's zone. */
export const useSeries = (
  pool: Accessor<string | null>,
  start: Accessor<Start | null>,
) =>
  useApiQuery(() => {
    const chosen = pool();
    const begins = start();
    return {
      key: ["overview", "series", chosen, begins?.key ?? null],
      call:
        begins === null
          ? null
          : (client: Client) =>
              Effect.gen(function* () {
                const to = yield* Clock.currentTimeMillis;
                const from = begins.at(to);
                const series = yield* client.traffic.series({
                  query: {
                    from: instant(from),
                    to: instant(to),
                    tz: viewerZone,
                    by: "pool",
                    ...selection(chosen),
                  },
                });
                return { ...series, from, to };
              }),
      refetchInterval: thirtySeconds,
      keepPrevious: true,
    };
  });

export type SeriesAnswer = NonNullable<ReturnType<typeof useSeries>["data"]>;

/** The range's traffic by project or by model, its 50 with the most requests. */
export const useBreakdown = (
  by: "project" | "model",
  pool: Accessor<string | null>,
  start: Accessor<Start | null>,
  enabled: Accessor<boolean>,
) =>
  useApiQuery(() => {
    const chosen = pool();
    const from = start();
    return {
      key: ["overview", "breakdown", by, chosen, from?.key ?? null],
      call: from === null ? null : breakdownSince(from.at, by, chosen, 50),
      refetchInterval: thirtySeconds,
      keepPrevious: true,
      enabled: enabled(),
    };
  });

/** A pool's projects or models over the last 30 days, ranked by tokens among its 500 with the most requests. */
export const useTop = (by: "project" | "model", pool: Accessor<string>) =>
  useApiQuery(() => {
    const chosen = pool();
    return {
      key: ["overview", "top", by, chosen],
      call: breakdownSince((now) => now - thirtyDays, by, chosen, 500),
      refetchInterval: thirtySeconds,
    };
  });

const readReportedThrough = (client: Client) =>
  client.reports.reportedThrough();

export type Reporter = Effect.Success<
  ReturnType<typeof readReportedThrough>
>["reporters"][number];

/** How far each machine has reported each client's calls to each observed pool, late or not as the hub says. */
export const useReportedThrough = () =>
  useApiQuery(() => ({
    key: ["overview", "reported-through"],
    call: readReportedThrough,
    refetchInterval: thirtySeconds,
  }));
