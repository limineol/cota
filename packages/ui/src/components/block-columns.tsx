import type { JSX } from "@solidjs/web";
import {
  createMemo,
  createSignal,
  For,
  onSettled,
  Repeat,
  Show,
} from "solid-js";
import { type Tint, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";

interface Series {
  readonly key: string;
  readonly label: string;
  readonly tint: Tint;
  readonly mark?: JSX.Element;
}

interface ColumnPart {
  readonly blocks: number;
  /** The part's value as written, or null when the bucket has none of it. */
  readonly value: string | null;
}

interface BlockColumn {
  readonly key: string;
  /** The bucket's span, as the readout names it. */
  readonly label: string;
  /** The bucket's start, as an axis tick. */
  readonly tick: string;
  readonly total: string;
  /** One per series, in the series' order. */
  readonly parts: ReadonlyArray<ColumnPart>;
}

interface ColumnsLayout {
  /** One block's worth, as the readout names it. */
  readonly unit: string;
  readonly columns: ReadonlyArray<BlockColumn>;
}

const smallestPitch = 6;
const largestPitch = 18;
const tickRow = 18;

const stepOf = (
  key: string,
  active: number | null,
  last: number,
): number | null | undefined => {
  if (last < 0) return undefined;
  if (key === "ArrowRight")
    return active === null ? 0 : Math.min(last, active + 1);
  if (key === "ArrowLeft")
    return active === null ? last : Math.max(0, active - 1);
  if (key === "Home") return 0;
  if (key === "End") return last;
  if (key === "Escape") return null;
  return undefined;
};

/**
 * Stacked columns of blocks of one unit, drawn as SVG at the width of their
 * container. `fit` is asked for the columns once the chart knows how many fit
 * across it.
 */
function BlockColumns(props: {
  series: ReadonlyArray<Series>;
  fit: (capacity: number) => ColumnsLayout;
  label: string;
  empty: JSX.Element;
  class?: string;
}) {
  let plot: HTMLDivElement | undefined;
  const [width, setWidth] = createSignal(0);
  const [active, setActive] = createSignal<number | null>(null);

  onSettled(() => {
    const node = plot;
    if (node === undefined) return;
    setWidth(node.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  });

  const layout = createMemo(() =>
    width() === 0
      ? null
      : props.fit(Math.max(1, Math.floor(width() / smallestPitch))),
  );
  const columns = () => layout()?.columns ?? [];
  const heights = createMemo(() =>
    columns().map((column) =>
      column.parts.reduce((sum, part) => sum + part.blocks, 0),
    ),
  );
  const hasData = () => heights().some((height) => height > 0);
  const pitch = () =>
    Math.min(largestPitch, width() / Math.max(1, columns().length));
  const gap = () => (pitch() >= 9 ? 2 : 1);
  const base = () => Math.max(1, ...heights()) * pitch();
  const ticks = () => Math.min(width() < 500 ? 3 : 6, columns().length);
  const focus = () => {
    const at = active();
    return at === null ? undefined : columns()[at];
  };

  const stacksOf = (column: BlockColumn) => {
    let below = 0;
    return column.parts.map((part, at) => {
      const from = below;
      below += part.blocks;
      return {
        tint: props.series[at]?.tint ?? "neutral",
        from,
        blocks: part.blocks,
      };
    });
  };

  const tickOf = (index: number) => {
    const count = ticks();
    const at = Math.round(
      (index / Math.max(1, count - 1)) * (columns().length - 1),
    );
    const column = columns()[at];
    if (column === undefined) return undefined;
    const anchor: "start" | "middle" | "end" =
      index === 0 ? "start" : index === count - 1 ? "end" : "middle";
    const x =
      anchor === "start"
        ? at * pitch()
        : anchor === "end"
          ? (at + 1) * pitch() - gap()
          : (at + 0.5) * pitch();
    return { column, anchor, x };
  };

  const onKeyDown: JSX.EventHandler<HTMLDivElement, KeyboardEvent> = (
    event,
  ) => {
    const next = stepOf(event.key, active(), columns().length - 1);
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };

  const onMouseMove: JSX.EventHandler<HTMLDivElement, MouseEvent> = (event) => {
    if (!hasData()) return;
    const left = event.currentTarget.getBoundingClientRect().left;
    const at = Math.floor((event.clientX - left) / pitch());
    setActive(at >= 0 && at < columns().length ? at : null);
  };

  return (
    <div data-slot="block-columns" class={cn("min-w-0", props.class)}>
      <div
        aria-live="polite"
        class="mb-2.5 flex min-h-5 flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-text-2"
      >
        <Show
          when={focus()}
          fallback={
            layout() !== null && hasData() ? (
              <span>
                One block is <span class="tabular-nums">{layout()?.unit}</span>.
                Hover a column, or focus the chart and use the arrow keys.
              </span>
            ) : null
          }
        >
          {(column) => (
            <>
              <strong class="font-medium text-text tabular-nums">
                {column().label}
              </strong>
              <span class="tabular-nums">{column().total} total</span>
              <For each={props.series}>
                {(entry, index) => (
                  <Show when={column().parts[index()]?.value != null}>
                    <span class="inline-flex items-center gap-1.5">
                      {entry.mark ?? (
                        <span
                          aria-hidden="true"
                          class={cn(
                            "size-2 shrink-0 rounded-block bg-hue",
                            tintClass[entry.tint],
                          )}
                        />
                      )}
                      {entry.label}
                      <span class="text-text tabular-nums">
                        {column().parts[index()]?.value}
                      </span>
                    </span>
                  </Show>
                )}
              </For>
            </>
          )}
        </Show>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset groups form controls, and this is a chart read with the arrow keys */}
      <div
        ref={plot}
        role="group"
        aria-label={`${props.label}. Use the arrow keys to read each column.`}
        tabindex={hasData() ? 0 : -1}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onMouseMove={onMouseMove}
        onMouseLeave={() => setActive(null)}
        class="relative rounded-control outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-text"
      >
        {layout() === null ? null : !hasData() ? (
          <div class="py-12 text-center text-text-2">{props.empty}</div>
        ) : (
          <svg
            aria-hidden="true"
            width={width()}
            height={base() + 1 + tickRow}
            class="block overflow-visible"
          >
            <For each={columns()}>
              {(column, index) => (
                <g
                  class={cn(
                    "transition-state",
                    active() !== null && active() !== index() && "opacity-35",
                  )}
                >
                  <For each={stacksOf(column)}>
                    {(stack) => (
                      <g class={cn("fill-hue", tintClass[stack.tint])}>
                        <Repeat count={stack.blocks}>
                          {(level) => (
                            <rect
                              x={index() * pitch()}
                              y={base() - (stack.from + level + 1) * pitch()}
                              width={pitch() - gap()}
                              height={pitch() - gap()}
                              rx={pitch() >= 9 ? 2 : 1}
                            />
                          )}
                        </Repeat>
                      </g>
                    )}
                  </For>
                </g>
              )}
            </For>
            <line
              x1={0}
              x2={width()}
              y1={base() + 0.5}
              y2={base() + 0.5}
              class="stroke-border-strong"
            />
            <Repeat count={ticks()}>
              {(index) => (
                <Show when={tickOf(index)}>
                  {(tick) => (
                    <text
                      x={tick().x}
                      y={base() + 1 + tickRow - 4}
                      text-anchor={tick().anchor}
                      class="fill-text-3 text-xs tabular-nums"
                    >
                      {tick().column.tick}
                    </text>
                  )}
                </Show>
              )}
            </Repeat>
          </svg>
        )}
      </div>
    </div>
  );
}

export { type BlockColumn, BlockColumns, type ColumnsLayout, type Series };
