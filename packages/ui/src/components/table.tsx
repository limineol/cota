import { type ComponentProps, Dynamic, type JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { ArrowDown, ArrowUp } from "./icons.tsx";
import { MagnitudeBar } from "./magnitude-bar.tsx";

/** A compact table of figures: its first and last columns flush with the panel, numbers right-aligned. */
function Table(props: ComponentProps<"table">) {
  const rest = omit(props, "class");
  return (
    <div data-slot="table-container" class="relative w-full overflow-x-auto">
      <table
        data-slot="table"
        class={cn("w-full border-collapse tabular-nums", props.class)}
        {...rest}
      />
    </div>
  );
}

/** The heads; `from` keeps them for assistive technology only below a width of the list panel, where one column is left and a lone head would only push the rows down. */
function TableHeader(
  props: ComponentProps<"thead"> & { from?: Shown | undefined },
) {
  const rest = omit(props, "class", "from");
  return (
    <thead
      data-slot="table-header"
      class={cn(props.from !== undefined && headsFrom[props.from], props.class)}
      {...rest}
    />
  );
}

/**
 * The rows, or, `linked`, one item's rows (its row and what continues it,
 * such as a search's snippet) as one link: its `TableLabel` is stretched
 * over them, and their ground darkens on hover and while the link has the
 * focus. A table holds one such body per item. `marked` sets apart the item
 * the page led the reader to.
 */
function TableBody(
  props: ComponentProps<"tbody"> & {
    linked?: boolean | undefined;
    marked?: boolean | undefined;
  },
) {
  const rest = omit(props, "class", "linked", "marked");
  return (
    <tbody
      data-slot="table-body"
      data-linked={props.linked ? "" : undefined}
      data-marked={props.marked ? "" : undefined}
      class={cn(
        "last:[&>tr:last-child>td]:border-b-0 data-marked:bg-surface-3",
        props.linked &&
          "group/row relative transition-state hover:bg-surface-2 has-[[data-slot=table-label]:focus-visible]:bg-surface-2 [&>tr:not(:last-child)>td]:border-b-0",
        props.class,
      )}
      {...rest}
    />
  );
}

function TableRow(props: ComponentProps<"tr">) {
  return <tr data-slot="table-row" {...props} />;
}

/** From which width of its `ListPanel` a column is shown: 512px, 672px, 896px or 1024px. */
type Shown = "sm" | "md" | "lg" | "xl";

const shownFrom: Record<Shown, string> = {
  sm: "hidden @lg/panel:table-cell",
  md: "hidden @2xl/panel:table-cell",
  lg: "hidden @4xl/panel:table-cell",
  xl: "hidden @5xl/panel:table-cell",
};

const headsFrom: Record<Shown, string> = {
  sm: "@max-lg/panel:[&_th]:sr-only",
  md: "@max-2xl/panel:[&_th]:sr-only",
  lg: "@max-4xl/panel:[&_th]:sr-only",
  xl: "@max-5xl/panel:[&_th]:sr-only",
};

const cell = (column: Column) =>
  cn(
    "px-3 first:pl-0 last:pr-0",
    column.numeric ? "text-right whitespace-nowrap" : "text-left",
    column.wide && "hidden wide:table-cell",
    column.from !== undefined && shownFrom[column.from],
  );

interface Column {
  /** Aligns the column right, with its figures. */
  numeric?: boolean | undefined;
  /** Shows the column only from the `wide` breakpoint. */
  wide?: boolean | undefined;
  /** Shows the column only from a width of its list panel. */
  from?: Shown | undefined;
}

/** A column's heading; `sorted` says the rows are in its order. */
function TableHead(
  props: ComponentProps<"th"> &
    Column & { sorted?: "ascending" | "descending" | undefined },
) {
  const rest = omit(props, "class", "numeric", "wide", "from", "sorted");
  return (
    <th
      data-slot="table-head"
      aria-sort={props.sorted}
      class={cn(
        cell(props),
        "border-b border-border py-2 text-xs font-medium whitespace-nowrap text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * What orders the rows by a column, in its head: a link given by `render`,
 * or a button. The column the rows are in the order of shows an arrow, on
 * the side away from its figures.
 */
function TableSort(
  props: ComponentProps<"button"> & {
    render?: Render<HTMLButtonElement> | undefined;
    sorted?: "ascending" | "descending" | undefined;
    numeric?: boolean | undefined;
  },
) {
  const rest = omit(props, "render", "sorted", "numeric", "class", "children");
  return (
    <Rendering
      tag="button"
      render={props.render}
      class={cn(
        "group/sort relative cursor-pointer rounded-control font-medium whitespace-nowrap text-text-3 transition-state outline-none hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
        props.sorted !== undefined && "text-text",
        props.class,
      )}
      {...rest}
    >
      {props.children}
      <Dynamic
        component={props.sorted === "ascending" ? ArrowUp : ArrowDown}
        aria-hidden="true"
        class={cn(
          "absolute top-1/2 size-3 -translate-y-1/2",
          props.numeric ? "right-full mr-0.75" : "left-full ml-0.75",
          props.sorted === undefined &&
            "opacity-0 transition-state group-hover/sort:opacity-100",
        )}
      />
    </Rendering>
  );
}

function TableCell(props: ComponentProps<"td"> & Column) {
  const rest = omit(props, "class", "numeric", "wide", "from");
  return (
    <td
      data-slot="table-cell"
      class={cn(
        cell(props),
        "border-b border-border/60 py-2.25 align-middle text-text-2",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * A row's name, cut short with an ellipsis rather than wrapped. Given a link
 * by `render`, it leads to what the row counts; in a `linked` body the link
 * is stretched over the item's rows.
 */
function TableLabel(
  props: JSX.HTMLAttributes<HTMLElement> & { render?: Render | undefined },
) {
  const rest = omit(props, "render", "class");
  return (
    <Rendering
      tag="span"
      render={props.render}
      class={cn(
        "min-w-0 truncate text-text",
        props.render !== undefined &&
          "rounded-control decoration-text-3 underline-offset-3 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text group-data-linked/row:group-hover/row:underline group-data-linked/row:after:absolute group-data-linked/row:after:inset-0 group-data-linked/row:focus-visible:outline-0 group-data-linked/row:focus-visible:after:outline-2 group-data-linked/row:focus-visible:after:-outline-offset-2 group-data-linked/row:focus-visible:after:outline-text",
        props.class,
      )}
      {...rest}
      data-slot="table-label"
    />
  );
}

/** A quiet second line under a cell's value, on one line. */
function TableSecondary(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="table-secondary"
      class={cn("mt-0.5 block truncate text-sm text-text-3", props.class)}
      {...rest}
    />
  );
}

/** A short count beside a row's name that needs attention, such as its errors. */
function TableFlag(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="table-flag"
      class={cn(
        "shrink-0 text-xs whitespace-nowrap text-danger tabular-nums",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * A numeric cell's share of the column's largest, as a hairline of at most
 * 3rem under the figure and ending at its right edge; it takes no height,
 * so the figure keeps the row's line.
 */
function TableMagnitude(props: { fraction: number }) {
  return (
    <MagnitudeBar
      fraction={props.fraction}
      from="end"
      class="-mb-1.75 mt-1.25 ml-auto w-12"
    />
  );
}

export {
  Table,
  TableBody,
  TableCell,
  TableFlag,
  TableHead,
  TableHeader,
  TableLabel,
  TableMagnitude,
  TableRow,
  TableSecondary,
  TableSort,
};
