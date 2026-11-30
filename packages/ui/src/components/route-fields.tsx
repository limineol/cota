import type { JSX } from "@solidjs/web";
import { cn } from "#lib/utils.ts";
import { ArrowRight } from "./icons.tsx";

const grid =
  "grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 @2xl/panel:grid-cols-[minmax(0,1fr)_1rem_minmax(0,15rem)]";

/**
 * A rule read as a sentence, in a row of a list panel's table: what it
 * matches, an arrow, and what it leads to, such as a route's pattern and its
 * pool. On one line from the panel's 672px, in columns that line up from row
 * to row; below that, what it leads to goes under what it matches, after the
 * arrow.
 */
function RouteFields(props: {
  match: JSX.Element;
  target: JSX.Element;
  class?: string;
}) {
  return (
    <div data-slot="route-fields" class={cn(grid, props.class)}>
      <div class="col-span-2 flex min-w-0 items-center @2xl/panel:col-span-1">
        {props.match}
      </div>
      <ArrowRight
        aria-hidden="true"
        class="size-4 justify-self-center text-text-3"
      />
      <div class="flex min-w-0 items-center">{props.target}</div>
    </div>
  );
}

/** The heads of `RouteFields`' two columns, lined up over them, inside one table head. */
function RouteFieldsHead(props: { match: JSX.Element; target: JSX.Element }) {
  return (
    <span data-slot="route-fields-head" class={grid}>
      <span class="col-span-2 @2xl/panel:col-span-1">{props.match}</span>
      <span aria-hidden="true" class="hidden @2xl/panel:block" />
      <span>{props.target}</span>
    </span>
  );
}

export { RouteFields, RouteFieldsHead };
