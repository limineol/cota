import { Badge } from "@cota/ui/components/badge";
import { TriangleAlert } from "@cota/ui/components/icons";
import {
  PoolFocus,
  PoolFocusBody,
  PoolFocusHead,
  PoolFocusLists,
  PoolFocusMeta,
  PoolFocusName,
  PoolFocusNote,
  PoolFocusProblem,
  PoolFocusState,
  PoolFocusSubheading,
  PoolFocusTitle,
  PoolFocusUsage,
  PoolFocusWindows,
} from "@cota/ui/components/pool-focus";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { RankItem, RankList } from "@cota/ui/components/rank-list";
import { Skeleton } from "@cota/ui/components/skeleton";
import { createMemo, For, Show } from "solid-js";
import type { Hue } from "#shared/domain/hues.ts";
import { ago, tokens } from "#shared/domain/quantities.ts";
import { useNameOf } from "#shared/names.tsx";
import { useNow } from "#shared/now.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { millis, tokensIn } from "#shared/words.ts";
import {
  allTimeLabel,
  allTimeNote,
  type Figures,
  LiveState,
  monthNote,
  sumOf,
  UsageFigure,
  WindowLine,
} from "./pools.tsx";
import { type BreakdownRow, type Pool, useTop } from "./queries.ts";
import { FocusReportedThrough } from "./reported.tsx";
import { kindName, noWindows, readingProblem } from "./words.ts";

const topRows = 5;

function TopList(props: {
  readonly title: string;
  readonly kind: "project" | "model";
  readonly rows: ReadonlyArray<BreakdownRow> | undefined;
  readonly hue: Hue;
  readonly since: string | null;
}) {
  const nameOf = useNameOf();
  const heading = () =>
    `${props.title} · ${props.since === null ? "last 30 days" : `since ${props.since}`}`;
  const id = () => `top-${props.kind}`;
  const ranked = createMemo(() =>
    (props.rows ?? [])
      .toSorted((a, b) => tokensIn(b.usage) - tokensIn(a.usage))
      .slice(0, topRows),
  );
  const peak = createMemo(() =>
    Math.max(1, ...ranked().map((row) => tokensIn(row.usage))),
  );
  return (
    <section aria-labelledby={id()}>
      <PoolFocusSubheading id={id()}>{heading()}</PoolFocusSubheading>
      {props.rows === undefined ? (
        <Skeleton class="h-20 w-full" />
      ) : ranked().length === 0 ? (
        <PoolFocusNote>
          {props.since === null
            ? "Nothing in the last 30 days."
            : `Nothing since ${props.since}.`}
        </PoolFocusNote>
      ) : (
        <RankList>
          <For each={ranked()}>
            {(row) => (
              <RankItem
                label={
                  <span title={row.key}>
                    {row.key === ""
                      ? `No ${props.kind}`
                      : nameOf(props.kind, row.key)}
                  </span>
                }
                value={tokens(tokensIn(row.usage))}
                fraction={tokensIn(row.usage) / peak()}
                hue={props.hue}
              />
            )}
          </For>
        </RankList>
      )}
    </section>
  );
}

/** One pool in full: its plan and state, every window with its pace, its traffic, and where its tokens went. */
export function PoolInFocus(props: {
  readonly pool: Pool;
  readonly hue: Hue;
  readonly figures: Figures;
  readonly since: string | null;
  /** When the request log begins, `null` when it is empty, until read `undefined`. */
  readonly first: number | null | undefined;
  readonly showAllTime: boolean;
}) {
  const now = useNow();
  const nameOf = useNameOf();
  const projects = useTop("project", () => props.pool.id);
  const models = useTop("model", () => props.pool.id);
  const problem = () =>
    props.pool.windows.length > 0 ? readingProblem(props.pool) : null;
  const today = createMemo(() =>
    sumOf(props.figures.today === undefined ? [] : [props.figures.today]),
  );
  const month = createMemo(() =>
    sumOf(props.figures.month === undefined ? [] : [props.figures.month]),
  );
  const allTimeNoteOf = () =>
    props.first === null || props.first === undefined
      ? undefined
      : allTimeNote(props.first);
  return (
    <PoolFocus aria-labelledby="focus-name">
      <PoolFocusHead>
        <PoolFocusTitle>
          <PoolMark
            hue={props.hue}
            name={props.pool.id}
            glyph={glyphOf(props.pool.provider)}
            size="lg"
          />
          <PoolFocusName id="focus-name" title={props.pool.id}>
            {nameOf("pool", props.pool.id)}
          </PoolFocusName>
          <Show when={props.pool.plan !== null}>
            <Badge>{props.pool.plan}</Badge>
          </Show>
          <PoolFocusMeta>
            {kindName[props.pool.kind]} · {props.pool.provider}
          </PoolFocusMeta>
        </PoolFocusTitle>
        <PoolFocusState>
          <LiveState figures={props.figures} since={props.since} />
          <Show when={props.pool.observedAt}>
            {(observedAt) => (
              <span>Updated {ago(now() - millis(observedAt()))}</span>
            )}
          </Show>
        </PoolFocusState>
      </PoolFocusHead>
      <Show when={problem() !== null}>
        <PoolFocusProblem>
          <TriangleAlert aria-hidden="true" />
          {problem()}
        </PoolFocusProblem>
      </Show>
      <PoolFocusBody>
        <PoolFocusWindows
          aria-label={
            props.pool.kind === "observed"
              ? "Quota windows and reported through"
              : "Quota windows"
          }
        >
          <For
            each={props.pool.windows}
            fallback={
              <PoolFocusNote>{noWindows(props.pool).long}</PoolFocusNote>
            }
          >
            {(window) => (
              <WindowLine
                window={window}
                pool={props.pool.id}
                hue={props.hue}
                detailed
              />
            )}
          </For>
          <Show when={props.pool.kind === "observed"}>
            <FocusReportedThrough pool={props.pool} />
          </Show>
        </PoolFocusWindows>
        <PoolFocusUsage aria-label={`${nameOf("pool", props.pool.id)} traffic`}>
          <Show
            when={props.figures.loaded}
            fallback={
              <>
                <Skeleton class="h-16 w-full" />
                <Skeleton class="h-16 w-full" />
              </>
            }
          >
            <UsageFigure
              label="Today"
              sum={today()}
              size="xl"
              variant="plain"
            />
            <UsageFigure
              label={
                props.since === null ? "Last 30 days" : `Since ${props.since}`
              }
              sum={month()}
              size="xl"
              variant="plain"
              note={monthNote(today(), month(), props.since)}
            />
          </Show>
          <Show when={props.showAllTime}>
            <Show
              when={props.figures.allTime}
              fallback={<Skeleton class="h-16 w-full" />}
            >
              {(allTime) => (
                <UsageFigure
                  label={allTimeLabel}
                  sum={allTime()}
                  size="xl"
                  variant="plain"
                  note={allTimeNoteOf()}
                />
              )}
            </Show>
          </Show>
        </PoolFocusUsage>
      </PoolFocusBody>
      <PoolFocusLists>
        <TopList
          title="Top projects"
          kind="project"
          rows={projects.data?.rows}
          hue={props.hue}
          since={props.since}
        />
        <TopList
          title="Top models"
          kind="model"
          rows={models.data?.rows}
          hue={props.hue}
          since={props.since}
        />
      </PoolFocusLists>
    </PoolFocus>
  );
}
