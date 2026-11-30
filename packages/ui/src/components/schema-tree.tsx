import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { ChevronRight, Table2 } from "./icons.tsx";
import { Skeleton } from "./skeleton.tsx";

/**
 * A rail of a database's tables beside what uses them, in a page that is a
 * `@container`: side by side from 896px of the page, the rail sticky as the
 * page scrolls; below that the rail above, shown only while `open`.
 */
function SchemaLayout(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="schema-layout"
      class={cn(
        "grid items-start gap-4 @4xl:grid-cols-[17rem_minmax(0,1fr)] @4xl:gap-5",
        props.class,
      )}
      {...rest}
    />
  );
}

function SchemaRail(props: ComponentProps<"aside"> & { open?: boolean }) {
  const rest = omit(props, "open", "class");
  return (
    <aside
      data-slot="schema-rail"
      data-open={props.open ? "" : undefined}
      class={cn(
        "hidden max-h-80 min-w-0 flex-col gap-2.5 rounded-card border border-border bg-surface p-3.5 data-open:flex",
        "@4xl:sticky @4xl:top-6 @4xl:flex @4xl:max-h-[calc(100dvh-3rem)]",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The rail's button below the width where it fits beside the editor. */
function SchemaToggle(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="schema-toggle"
      class={cn("@4xl:hidden", props.class)}
      {...rest}
    />
  );
}

/** The rail's heading and a quiet note beside it. */
function SchemaHead(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="schema-head"
      class={cn(
        "flex items-baseline justify-between gap-3 text-sm text-text-3 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The tables, scrolling on their own inside the rail. */
function SchemaTables(props: ComponentProps<"ul">) {
  const rest = omit(props, "class");
  return (
    <ul
      data-slot="schema-tables"
      class={cn(
        "-mx-1.5 m-0 flex min-h-0 list-none flex-col overflow-y-auto p-0 [scrollbar-width:thin]",
        props.class,
      )}
      {...rest}
    />
  );
}

const nameButton =
  "flex min-w-0 cursor-pointer items-center gap-1.5 rounded-control text-left font-mono text-sm text-text outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text";

/**
 * A table: a button that opens its columns, its name as a button that calls
 * `onInsert`, and a `figure` beside it, with `detail` as its tooltip. Open,
 * it shows `about` it above its columns.
 */
function SchemaTable(props: {
  name: string;
  figure?: JSX.Element;
  detail?: string;
  about?: JSX.Element;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: () => void;
  class?: string;
  children?: JSX.Element;
}) {
  return (
    <li data-slot="schema-table" class={cn("min-w-0", props.class)}>
      <div class="grid h-7 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-0.5 rounded-control pr-1.5 transition-state hover:bg-surface-2">
        <button
          type="button"
          aria-expanded={props.open ? "true" : "false"}
          aria-label={`Columns of ${props.name}`}
          onClick={() => props.onOpenChange(!props.open)}
          class="grid size-6 cursor-pointer place-items-center rounded-control text-text-3 outline-none hover:text-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text"
        >
          <ChevronRight
            aria-hidden="true"
            class={cn("size-3.5 transition-move", props.open && "rotate-90")}
          />
        </button>
        <button
          type="button"
          onClick={() => props.onInsert()}
          title={props.detail}
          class={nameButton}
        >
          <Table2 aria-hidden="true" class="size-3.5 shrink-0 text-text-3" />
          <span class="truncate">{props.name}</span>
        </button>
        {props.figure === undefined ? null : (
          <span class="text-xs text-text-3 tabular-nums">{props.figure}</span>
        )}
      </div>
      {props.open ? (
        <div class="mb-1.5 ml-3 border-l border-border pl-2">
          {props.about === undefined ? null : (
            <div class="px-1.5 pt-0.5 pb-1 text-xs text-pretty text-text-3 tabular-nums [&_p]:m-0">
              {props.about}
            </div>
          )}
          <ul class="m-0 list-none p-0">{props.children}</ul>
        </div>
      ) : null}
    </li>
  );
}

/** A column: its name as a button that calls `onInsert`, its type, and its comment under them when it has one. */
function SchemaColumn(props: {
  name: string;
  type: string;
  comment?: string;
  onInsert: () => void;
  class?: string;
}) {
  return (
    <li data-slot="schema-column" class={cn("min-w-0", props.class)}>
      <button
        type="button"
        onClick={() => props.onInsert()}
        class="flex w-full min-w-0 cursor-pointer items-baseline justify-between gap-2.5 rounded-control px-1.5 py-0.75 text-left font-mono text-sm outline-none transition-state hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text"
      >
        <span class="truncate text-text">{props.name}</span>
        <span class="max-w-1/2 shrink-0 truncate text-xs text-text-3">
          {props.type}
        </span>
      </button>
      {(props.comment ?? "") === "" ? null : (
        <p class="m-0 line-clamp-2 px-1.5 pb-1 text-xs text-text-3">
          {props.comment}
        </p>
      )}
    </li>
  );
}

/** A line in place of the tables: while they load, when none match, or why they cannot be read. */
function SchemaNote(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="schema-note"
      class={cn("m-0 px-1.5 py-1 text-sm text-pretty text-text-3", props.class)}
      {...rest}
    />
  );
}

/** The tables held while they load, shaped like five of them. */
function SchemaSkeleton(props: { class?: string }) {
  return (
    <div
      data-slot="schema-skeleton"
      class={cn("flex flex-col gap-3 py-1.5", props.class)}
    >
      <Skeleton class="w-3/5" />
      <Skeleton class="w-2/5" />
      <Skeleton class="w-1/2" />
      <Skeleton class="w-3/5" />
      <Skeleton class="w-1/3" />
    </div>
  );
}

export {
  SchemaColumn,
  SchemaHead,
  SchemaLayout,
  SchemaNote,
  SchemaRail,
  SchemaSkeleton,
  SchemaTable,
  SchemaTables,
  SchemaToggle,
};
