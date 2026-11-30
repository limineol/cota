import type { ComponentProps, JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { CornerDownRight } from "./icons.tsx";

/**
 * Tasks as a list panel's body: `TaskGroup`s, each a band (`TaskGroupHead`)
 * over its `TaskRows`. Each row is a task, a subtask or a session; what it
 * says of itself is on its left, its figures on its right (`aside`),
 * and below the panel's middle width those figures go under its title.
 */
function TaskList(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="task-list"
      class={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-card",
        props.class,
      )}
      {...rest}
    />
  );
}

function TaskGroup(props: ComponentProps<"section">) {
  const rest = omit(props, "class");
  return (
    <section
      data-slot="task-group"
      class={cn("group/group flex min-w-0 flex-col", props.class)}
      {...rest}
    />
  );
}

/** A group's band: its mark and name as its heading, how many it holds, and at its end what leads on from it. */
function TaskGroupHead(
  props: ComponentProps<"div"> & {
    count?: JSX.Element;
    end?: JSX.Element;
    headingId?: string | undefined;
  },
) {
  const rest = omit(props, "class", "count", "end", "headingId", "children");
  return (
    <div
      data-slot="task-group-head"
      class={cn(
        "flex min-h-10 items-center gap-2.5 border-b border-border bg-surface-2 px-3.5 text-sm group-not-first/group:border-t wide:px-5",
        props.class,
      )}
      {...rest}
    >
      <h2
        id={props.headingId}
        class="flex min-w-0 items-center gap-2.5 font-medium text-text"
      >
        {props.children}
      </h2>
      <Show when={props.count !== undefined}>
        <span class="text-text-3 tabular-nums">{props.count}</span>
      </Show>
      <Show when={props.end}>
        <span class="ml-auto flex shrink-0 items-center gap-3 text-text-2">
          {props.end}
        </span>
      </Show>
    </div>
  );
}

function TaskRows(props: ComponentProps<"ul">) {
  const rest = omit(props, "class");
  return (
    <ul
      data-slot="task-rows"
      class={cn("m-0 flex list-none flex-col p-0", props.class)}
      {...rest}
    />
  );
}

/**
 * One row; `under` when it belongs to the row above it, a subtask under its
 * task or a session under either. Its `aside`, its figures, stands at its
 * right edge from the panel's middle width.
 */
function TaskRow(
  props: ComponentProps<"li"> & {
    under?: boolean | undefined;
    aside?: JSX.Element;
  },
) {
  const rest = omit(props, "class", "under", "aside", "children");
  return (
    <li
      data-slot="task-row"
      data-under={props.under ? "" : undefined}
      class={cn(
        "grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 border-b border-border px-3.5 py-2 transition-state last:border-b-0 hover:bg-surface-2 wide:px-5",
        props.under && "pl-6 wide:pl-8",
        props.class,
      )}
      {...rest}
    >
      <div class="flex min-w-0 items-start gap-2">
        <Show when={props.under}>
          <CornerDownRight
            aria-hidden="true"
            class="mt-0.75 size-3.5 shrink-0 text-text-3"
          />
        </Show>
        <div class="flex min-w-0 flex-1 flex-col gap-0.75">
          {props.children}
        </div>
      </div>
      <Show when={props.aside}>
        <div
          data-slot="task-row-aside"
          class="hidden items-center justify-end gap-5 text-sm text-text-2 tabular-nums @2xl/panel:flex"
        >
          {props.aside}
        </div>
      </Show>
    </li>
  );
}

/** What a row says of itself on one line: its mark, its number, its title and what it links to. */
function TaskRowLine(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="task-row-line"
      class={cn("flex min-w-0 items-center gap-2.5", props.class)}
      {...rest}
    />
  );
}

/** A row's quieter second line: where a session ran, or the figures the panel has no room for. */
function TaskRowNote(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="task-row-note"
      class={cn(
        "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/** A task's number, in mono. */
function TaskNumber(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="task-number"
      class={cn(
        "shrink-0 font-mono text-xs text-text-3 tabular-nums",
        props.class,
      )}
      {...rest}
    />
  );
}

/** A row's title as the link to what it names, given by `render`. */
function TaskTitle(
  props: ComponentProps<"a"> & {
    render?: Render<HTMLAnchorElement> | undefined;
    quiet?: boolean | undefined;
  },
) {
  const rest = omit(props, "render", "class", "quiet");
  return (
    <Rendering
      tag="a"
      render={props.render}
      class={cn(
        "min-w-0 truncate font-medium text-text decoration-text-3 underline-offset-3 outline-none hover:underline focus-visible:underline",
        props.quiet && "font-normal text-text-3 line-through",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Something a task links to, as a small chip with its mark: a pull request, an issue, a page. */
function LinkChip(props: ComponentProps<"a"> & { icon?: JSX.Element }) {
  const rest = omit(props, "class", "icon", "children");
  return (
    <a
      data-slot="link-chip"
      class={cn(
        "inline-flex h-5.5 max-w-48 shrink-0 items-center gap-1 rounded-full border border-border bg-surface px-2 text-xs text-text-2 transition-state outline-none hover:border-border-strong hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:text-text-3",
        props.class,
      )}
      {...rest}
    >
      {props.icon}
      <span class="truncate">{props.children}</span>
    </a>
  );
}

/** A word that a task is ready for something, in green with its check. */
function ReadyFlag(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="ready-flag"
      class={cn(
        "inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full bg-ok/12 px-2 text-xs font-medium whitespace-nowrap text-ok",
        props.class,
      )}
      {...rest}
    />
  );
}

export {
  LinkChip,
  ReadyFlag,
  TaskGroup,
  TaskGroupHead,
  TaskList,
  TaskNumber,
  TaskRow,
  TaskRowLine,
  TaskRowNote,
  TaskRows,
  TaskTitle,
};
