import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** A stretch of a conversation under its heading, set off by a rule; the first of its list has none, the rule above it being the list's own. */
function Segment(props: ComponentProps<"section">) {
  const rest = omit(props, "class");
  return (
    <section
      data-slot="segment"
      class={cn("group/segment flex min-w-0 flex-col gap-3", props.class)}
      {...rest}
    />
  );
}

/** The segment's title, what it holds, and what can be done with it, on a line that wraps. */
function SegmentHead(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="segment-head"
      class={cn(
        "flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-border pt-3 group-first/segment:border-t-0 group-first/segment:pt-0",
        props.class,
      )}
      {...rest}
    />
  );
}

function SegmentTitle(props: ComponentProps<"h3">) {
  const rest = omit(props, "class");
  return (
    <h3
      data-slot="segment-title"
      class={cn("m-0 text-base font-semibold text-text", props.class)}
      {...rest}
    />
  );
}

function SegmentMeta(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="segment-meta"
      class={cn("m-0 flex-1 text-sm text-text-3 tabular-nums", props.class)}
      {...rest}
    />
  );
}

/** The wide button that reads a closed segment's transcript. */
function SegmentShow(props: ComponentProps<"button">) {
  const rest = omit(props, "class");
  return (
    <button
      type="button"
      data-slot="segment-show"
      class={cn(
        "flex w-full cursor-pointer flex-wrap items-baseline gap-x-2 rounded-panel border border-dashed border-border-strong px-4 py-3 text-left font-medium text-text transition-state outline-none hover:border-text-3 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text [&_span]:font-normal [&_span]:text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

export { Segment, SegmentHead, SegmentMeta, SegmentShow, SegmentTitle };
