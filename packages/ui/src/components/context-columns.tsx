import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, onSettled, Repeat } from "solid-js";
import { type Hue, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";

interface ContextColumn {
  readonly key: string;
  /** Blocks above the baseline: the largest prompt size the column holds. */
  readonly blocks: number;
  /** The other requests of its stretch, a small block each under the baseline, at most `mostOthers` of them drawn. */
  readonly others: number;
  readonly danger: boolean;
  /** On a column that begins a segment after the first, the words beside the rule before it. */
  readonly opens: string | null;
  /** What the column holds, read when it is hovered or focused; its `strong` parts read as figures. */
  readonly readout: JSX.Element;
}

interface ContextLayout {
  readonly columns: ReadonlyArray<ContextColumn>;
}

const smallestPitch = 6;
const largestPitch = 14;
const mostOthers = 3;
const labelRow = 16;
const tickRow = 18;
const characterWidth = 7;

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
 * A session's main requests as columns of blocks, oldest left, each as tall
 * as the largest prompt it holds, with a rule before each new segment, the
 * danger mark over a column with an error, and the other requests as small
 * blocks under the baseline. `fit` is asked for the columns once the chart
 * knows how many fit across it, a gap before each segment counted as one.
 * Hovering or focusing a column reads it; clicking it, or Enter, calls
 * `onActivate` with its key.
 */
function ContextColumns(props: {
  fit: (capacity: number) => ContextLayout;
  hue: Hue;
  label: string;
  start: string;
  end: string;
  onActivate: (key: string) => void;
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
  const slots = () =>
    columns().reduce((sum, column) => sum + (column.opens === null ? 1 : 2), 0);
  const pitch = () =>
    Math.max(
      smallestPitch,
      Math.min(largestPitch, width() / Math.max(1, slots())),
    );
  const gap = () => (pitch() >= 9 ? 2 : 1);
  const side = () => pitch() - gap();
  const small = () => Math.max(2, Math.round(side() / 2));
  const rows = () => Math.max(1, ...columns().map((column) => column.blocks));
  const base = () => labelRow + small() + 3 + rows() * pitch();
  const below = () => mostOthers * (small() + 1) + 3;
  const drawn = () => slots() * pitch();
  const across = () => Math.max(width(), drawn());
  const focus = () => {
    const at = active();
    return at === null ? undefined : columns()[at];
  };

  const fitsAfter = (x: number, words: string) =>
    x - pitch() / 2 + 2 + words.length * characterWidth <= across();

  const lefts = createMemo(() => {
    const placed: Array<number> = [];
    let slot = 0;
    for (const column of columns()) {
      if (column.opens !== null) slot += 1;
      placed.push(slot * pitch());
      slot += 1;
    }
    return placed;
  });

  const onKeyDown: JSX.EventHandler<HTMLDivElement, KeyboardEvent> = (
    event,
  ) => {
    const at = active();
    if ((event.key === "Enter" || event.key === " ") && at !== null) {
      event.preventDefault();
      const column = columns()[at];
      if (column !== undefined) props.onActivate(column.key);
      return;
    }
    const next = stepOf(event.key, at, columns().length - 1);
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };

  const columnAt = (event: MouseEvent & { currentTarget: HTMLDivElement }) => {
    const left = event.currentTarget.getBoundingClientRect().left;
    const x = event.clientX - left + event.currentTarget.scrollLeft;
    const at = lefts().findIndex((each) => x >= each && x < each + pitch());
    return at === -1 ? null : at;
  };

  return (
    <div data-slot="context-columns" class={cn("min-w-0", props.class)}>
      <div
        aria-live="polite"
        class="mb-2.5 flex min-h-5 flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-text-2 tabular-nums [&_strong]:font-medium [&_strong]:text-text"
      >
        {focus()?.readout}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset groups form controls, and this is a chart read with the arrow keys */}
      <div
        ref={plot}
        role="group"
        aria-label={`${props.label}. Use the arrow keys to read each column, and Enter to show its requests.`}
        tabindex={columns().length > 0 ? 0 : -1}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onMouseMove={(event) => setActive(columnAt(event))}
        onMouseLeave={() => setActive(null)}
        onClick={(event) => {
          const at = columnAt(event);
          const column = at === null ? undefined : columns()[at];
          if (column !== undefined) props.onActivate(column.key);
        }}
        class="relative cursor-pointer overflow-x-auto rounded-control outline-none [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-text"
      >
        {layout() === null ? (
          <svg
            aria-hidden="true"
            width={0}
            height={base() + below() + tickRow}
            class="block"
          />
        ) : (
          <svg
            aria-hidden="true"
            width={across()}
            height={base() + below() + tickRow}
            class="block"
          >
            <For each={columns()}>
              {(column, index) => (
                <g
                  class={cn(
                    "transition-state",
                    active() !== null && active() !== index() && "opacity-35",
                  )}
                >
                  {column.opens === null ? null : (
                    <g>
                      <line
                        x1={(lefts()[index()] ?? 0) - pitch() / 2 - gap() / 2}
                        x2={(lefts()[index()] ?? 0) - pitch() / 2 - gap() / 2}
                        y1={labelRow - 2}
                        y2={base() + below()}
                        stroke-dasharray="2 2"
                        class="stroke-text-3"
                      />
                      <text
                        x={
                          fitsAfter(lefts()[index()] ?? 0, column.opens)
                            ? (lefts()[index()] ?? 0) - pitch() / 2 + 2
                            : (lefts()[index()] ?? 0) - pitch() - 2
                        }
                        y={labelRow - 6}
                        text-anchor={
                          fitsAfter(lefts()[index()] ?? 0, column.opens)
                            ? "start"
                            : "end"
                        }
                        class="fill-text-3 text-xs"
                      >
                        {column.opens}
                      </text>
                    </g>
                  )}
                  <g class={cn("fill-hue", tintClass[props.hue])}>
                    <Repeat count={column.blocks}>
                      {(level) => (
                        <rect
                          x={lefts()[index()] ?? 0}
                          y={base() - (level + 1) * pitch()}
                          width={side()}
                          height={side()}
                          rx={pitch() >= 9 ? 2 : 1}
                        />
                      )}
                    </Repeat>
                  </g>
                  {column.danger ? (
                    <rect
                      x={(lefts()[index()] ?? 0) + (side() - small()) / 2}
                      y={base() - column.blocks * pitch() - small() - 3}
                      width={small()}
                      height={small()}
                      rx={1}
                      class="fill-danger"
                    />
                  ) : null}
                  <g class="fill-text-3">
                    <Repeat count={Math.min(mostOthers, column.others)}>
                      {(at) => (
                        <rect
                          x={(lefts()[index()] ?? 0) + (side() - small()) / 2}
                          y={base() + 3 + at * (small() + 1)}
                          width={small()}
                          height={small()}
                          rx={1}
                        />
                      )}
                    </Repeat>
                  </g>
                </g>
              )}
            </For>
            <line
              x1={0}
              x2={across()}
              y1={base() + 0.5}
              y2={base() + 0.5}
              class="stroke-border-strong"
            />
            <text
              x={0}
              y={base() + below() + tickRow - 4}
              class="fill-text-3 text-xs tabular-nums"
            >
              {props.start}
            </text>
            <text
              x={Math.min(across(), drawn() - gap())}
              y={base() + below() + tickRow - 4}
              text-anchor="end"
              class="fill-text-3 text-xs tabular-nums"
            >
              {props.end}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}

/** What a mark of the context columns stands for: a column in its hue, another request, an error, or a new segment. */
function ContextKey(props: {
  mark: "column" | "other" | "error" | "segment";
  hue?: Hue;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <li
      data-slot="context-key"
      class={cn("inline-flex min-w-0 items-center gap-1.5", props.class)}
    >
      {props.mark === "segment" ? (
        <span
          aria-hidden="true"
          class="h-3 w-0 shrink-0 border-l border-dashed border-text-3"
        />
      ) : (
        <span
          aria-hidden="true"
          class={cn(
            "shrink-0 rounded-block",
            props.mark === "column" &&
              cn("size-2.5 bg-hue", tintClass[props.hue ?? "neutral"]),
            props.mark === "other" && "size-1.5 bg-text-3",
            props.mark === "error" && "size-1.5 bg-danger",
          )}
        />
      )}
      {props.children}
    </li>
  );
}

export { type ContextColumn, ContextColumns, ContextKey, type ContextLayout };
