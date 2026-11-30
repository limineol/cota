import type { ComponentProps, JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  omit,
  onSettled,
  Show,
} from "solid-js";
import { cn } from "#lib/utils.ts";
import { Button } from "./button.tsx";
import { X } from "./icons.tsx";

/** The height of a row of a data grid, in pixels. */
const dataGridRowHeight = 28;

/** The height of a data grid's head, its columns' names over their types, in pixels. */
const headHeight = 44;

const widths = {
  xs: "w-20",
  sm: "w-28",
  md: "w-40",
  lg: "w-60",
  xl: "w-96",
} as const;

type DataGridWidth = keyof typeof widths;

interface DataGridColumn {
  readonly name: string;
  readonly type: string;
  /** Whether its values are numbers, set right and in tabular figures. */
  readonly numeric: boolean;
  readonly width: DataGridWidth;
}

/** What a cell shows: its text, cut short where it is long; nothing, for an empty string; or a null. */
type DataGridValue =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "empty" }
  | { readonly kind: "null" };

interface DataGridCell {
  readonly row: number;
  readonly column: number;
}

/** Which rows are drawn, from `first` up to but not including `last`. */
interface DataGridDrawn {
  readonly first: number;
  readonly last: number;
}

const overscan = 10;

/**
 * A panel holding a grid of an answer, what is said about it and the cell
 * inspected. While `stale`, as when another run is on its way, it is dimmed
 * to 55% after 150 ms.
 */
function DataGridPanel(
  props: ComponentProps<"div"> & { stale?: boolean | undefined },
) {
  const rest = omit(props, "class", "stale");
  return (
    <div
      data-slot="data-grid-panel"
      data-stale={props.stale ? "" : undefined}
      aria-busy={props.stale ? "true" : undefined}
      class={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-surface transition-state delay-150 data-stale:opacity-55",
        props.class,
      )}
      {...rest}
    />
  );
}

function SpacerRow(props: { height: number; columns: number }) {
  return (
    <Show when={props.height !== 0}>
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the room of the rows not drawn is no row of the grid */}
      <tr role="presentation">
        <td role="presentation" colspan={props.columns} class="border-0 p-0">
          <svg
            aria-hidden="true"
            class="block"
            width="1"
            height={props.height}
          />
        </td>
      </tr>
    </Show>
  );
}

function cellContent(value: DataGridValue): JSX.Element {
  switch (value.kind) {
    case "null":
      return (
        <>
          <span
            aria-hidden="true"
            class="font-sans text-xs font-medium tracking-wide text-text-3"
          >
            NULL
          </span>
          <span class="sr-only">null</span>
        </>
      );
    case "empty":
      return <span class="sr-only">empty string</span>;
    case "text":
      return value.text;
  }
}

/**
 * The rows of an answer under its columns' names and types, drawn only where
 * they are seen: `drawn` is asked which rows to draw for the view, scrolled
 * `top` pixels into the rows and `height` tall, and `cell` for each cell of
 * those. A click, or Enter on the cell the arrow keys reached, calls
 * `onInspect`; the inspected cell is `inspected`.
 */
function DataGrid(props: {
  label: string;
  columns: ReadonlyArray<DataGridColumn>;
  rows: number;
  drawn: (view: { top: number; height: number }) => DataGridDrawn;
  cell: (row: number, column: number) => DataGridValue;
  inspected?: DataGridCell | null | undefined;
  onInspect: (cell: DataGridCell) => void;
  class?: string | undefined;
}) {
  let scroller: HTMLDivElement | undefined;
  let table: HTMLTableElement | undefined;
  const [view, setView] = createSignal({ top: 0, height: 0 });
  const [active, setActive] = createSignal<DataGridCell>({ row: 0, column: 0 });
  const [focusing, setFocusing] = createSignal(false);

  const measure = (element: HTMLDivElement) =>
    setView({
      top: element.scrollTop,
      height: Math.max(0, element.clientHeight - headHeight),
    });

  onSettled(() => {
    const element = scroller;
    if (element === undefined) return;
    measure(element);
    const observer = new ResizeObserver(() => measure(element));
    observer.observe(element);
    return () => observer.disconnect();
  });

  const range = createMemo(() => props.drawn(view()), {
    equals: (a, b) => a.first === b.first && a.last === b.last,
  });
  const drawnRows = createMemo(() => {
    const { first, last } = range();
    return Array.from(
      { length: Math.max(0, last - first) },
      (_, offset) => first + offset,
    );
  });
  const held = createMemo(
    () => ({
      row: Math.min(active().row, Math.max(0, props.rows - 1)),
      column: Math.min(active().column, Math.max(0, props.columns.length - 1)),
    }),
    { equals: (a, b) => a.row === b.row && a.column === b.column },
  );

  createEffect(
    () => (focusing() ? { cell: active(), drawn: drawnRows() } : null),
    (reach) => {
      if (reach === null) return;
      const target = table?.querySelector<HTMLElement>(
        `[data-row="${reach.cell.row}"][data-column="${reach.cell.column}"]`,
      );
      if (target === null || target === undefined) return;
      setFocusing(false);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
  );

  const moveTo = (row: number, column: number) => {
    const next = {
      row: Math.min(Math.max(0, row), props.rows - 1),
      column: Math.min(Math.max(0, column), props.columns.length - 1),
    };
    const element = scroller;
    if (element !== undefined) {
      const above = next.row * dataGridRowHeight;
      const below = headHeight + (next.row + 1) * dataGridRowHeight;
      if (above < element.scrollTop) element.scrollTop = above;
      if (below > element.scrollTop + element.clientHeight) {
        element.scrollTop = below - element.clientHeight;
      }
    }
    setActive(next);
    setFocusing(true);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (props.rows === 0) return;
    const page = Math.max(1, Math.floor(view().height / dataGridRowHeight) - 1);
    const whole = event.ctrlKey || event.metaKey;
    const { row, column } = held();
    switch (event.key) {
      case "ArrowDown":
        moveTo(row + 1, column);
        break;
      case "ArrowUp":
        moveTo(row - 1, column);
        break;
      case "ArrowRight":
        moveTo(row, column + 1);
        break;
      case "ArrowLeft":
        moveTo(row, column - 1);
        break;
      case "PageDown":
        moveTo(row + page, column);
        break;
      case "PageUp":
        moveTo(row - page, column);
        break;
      case "Home":
        moveTo(whole ? 0 : row, 0);
        break;
      case "End":
        moveTo(whole ? props.rows - 1 : row, props.columns.length - 1);
        break;
      case "Enter":
      case " ":
        props.onInspect({ row, column });
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div
      ref={scroller}
      data-slot="data-grid"
      onScroll={(event) => measure(event.currentTarget)}
      class={cn(
        "relative max-h-112 min-h-0 overflow-auto [scrollbar-width:thin]",
        props.class,
      )}
    >
      <table
        ref={table}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a table whose cells the arrow keys reach is the WAI-ARIA data grid
        role="grid"
        aria-label={props.label}
        aria-rowcount={props.rows + 1}
        aria-colcount={props.columns.length + 1}
        onKeyDown={onKeyDown}
        class="w-0 min-w-full table-fixed border-separate border-spacing-0 text-sm"
      >
        <thead class="sticky top-0 z-10 bg-surface">
          <tr aria-rowindex={1} class="h-11">
            <th
              scope="col"
              aria-colindex={1}
              class="sticky left-0 z-10 w-14 border-r border-b border-r-border border-b-border-strong bg-surface pr-2.5 text-right text-xs font-normal text-text-3"
            >
              <span aria-hidden="true">#</span>
              <span class="sr-only">Row</span>
            </th>
            <For each={props.columns}>
              {(column, index) => (
                <th
                  scope="col"
                  aria-colindex={index() + 2}
                  title={`${column.name} · ${column.type}`}
                  class={cn(
                    "truncate border-r border-b border-r-border border-b-border-strong px-2.5 text-left font-normal",
                    widths[column.width],
                    column.numeric && "text-right",
                  )}
                >
                  <span class="block truncate font-medium text-text">
                    {column.name}
                  </span>
                  <span class="block truncate font-mono text-xs text-text-3">
                    {column.type}
                  </span>
                </th>
              )}
            </For>
          </tr>
        </thead>
        <tbody>
          <SpacerRow
            height={range().first * dataGridRowHeight}
            columns={props.columns.length + 1}
          />
          <For each={drawnRows()}>
            {(row) => (
              <tr aria-rowindex={row + 2} class="h-7 hover:bg-surface-2">
                <th
                  scope="row"
                  aria-colindex={1}
                  class="sticky left-0 border-r border-b border-r-border border-b-border/60 bg-surface pr-2.5 text-right text-xs font-normal text-text-3 tabular-nums"
                >
                  {row + 1}
                </th>
                <For each={props.columns}>
                  {(column, index) => (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the grid's own keys move between cells, and Enter inspects the one reached
                    // biome-ignore lint/a11y/useFocusableInteractive: the cell is focusable by its tabindex, which the rule knows only as React's tabIndex
                    <td
                      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a cell of a data grid is a gridcell, which can be selected
                      role="gridcell"
                      aria-colindex={index() + 2}
                      aria-selected={
                        props.inspected?.row === row &&
                        props.inspected.column === index()
                          ? "true"
                          : "false"
                      }
                      tabindex={
                        held().row === row && held().column === index() ? 0 : -1
                      }
                      data-row={row}
                      data-column={index()}
                      onClick={() => {
                        setActive({ row, column: index() });
                        props.onInspect({ row, column: index() });
                      }}
                      class={cn(
                        "cursor-pointer truncate border-r border-b border-r-border/60 border-b-border/60 px-2.5 font-mono text-text-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text aria-selected:bg-surface-3 aria-selected:text-text",
                        column.numeric && "text-right text-text tabular-nums",
                      )}
                    >
                      {cellContent(props.cell(row, index()))}
                    </td>
                  )}
                </For>
              </tr>
            )}
          </For>
          <SpacerRow
            height={Math.max(0, props.rows - range().last) * dataGridRowHeight}
            columns={props.columns.length + 1}
          />
        </tbody>
      </table>
    </div>
  );
}

/** A line about the answer under its grid: its figures, a note, and actions at its end. */
function DataGridFoot(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="data-grid-foot"
      class={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-border px-3.5 py-2 text-sm text-text-3 tabular-nums [&_strong]:font-medium [&_strong]:text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Actions at the end of the foot. */
function DataGridActions(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="data-grid-actions"
      class={cn("ml-auto flex items-center gap-1.5", props.class)}
      {...rest}
    />
  );
}

/** What the panel says in place of a grid: that the answer has no rows, or no columns. */
function DataGridMessage(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="data-grid-message"
      class={cn(
        "flex flex-col gap-1 px-3.5 py-6 text-text-2 [&_p]:m-0",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * The whole value of the cell inspected, under a line naming its row and
 * column, with `actions` (a copy) and a button that closes it.
 */
function DataGridInspector(props: {
  title: JSX.Element;
  actions?: JSX.Element;
  onClose: () => void;
  class?: string | undefined;
  children: JSX.Element;
}) {
  return (
    <section
      data-slot="data-grid-inspector"
      aria-label="The value inspected"
      class={cn(
        "flex flex-col gap-2 border-t border-border px-3.5 pt-2.5 pb-3.5",
        props.class,
      )}
    >
      <div class="flex min-w-0 items-center justify-between gap-3 text-sm text-text-2">
        <div class="min-w-0 truncate [&_code]:font-mono [&_code]:text-text-3 [&_strong]:font-medium [&_strong]:text-text">
          {props.title}
        </div>
        <div class="flex shrink-0 items-center gap-0.5">
          {props.actions}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close the value"
            title="Close the value"
            onClick={() => props.onClose()}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>
      {props.children}
    </section>
  );
}

/** A value that is text, whole, as it was written. */
function DataGridText(props: ComponentProps<"pre">) {
  const rest = omit(props, "class");
  return (
    <pre
      data-slot="data-grid-text"
      class={cn(
        "m-0 max-h-80 overflow-auto rounded-panel border border-border bg-surface-2 px-3.5 py-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-text-2",
        props.class,
      )}
      {...rest}
    />
  );
}

export {
  DataGrid,
  DataGridActions,
  type DataGridCell,
  type DataGridColumn,
  type DataGridDrawn,
  DataGridFoot,
  DataGridInspector,
  DataGridMessage,
  DataGridPanel,
  DataGridText,
  type DataGridValue,
  type DataGridWidth,
  dataGridRowHeight,
  overscan as dataGridOverscan,
};
