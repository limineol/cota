import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** Events newest first down a rule, each with its mark in a ring on the rule. */
function Timeline(props: ComponentProps<"ol">) {
  const rest = omit(props, "class");
  return (
    <ol
      data-slot="timeline"
      class={cn("m-0 flex list-none flex-col p-0", props.class)}
      {...rest}
    />
  );
}

/** One event: its `icon`, then what happened and, in `TimelineMeta`, when and where. */
function TimelineItem(props: ComponentProps<"li"> & { icon: JSX.Element }) {
  const rest = omit(props, "class", "icon", "children");
  return (
    <li
      data-slot="timeline-item"
      class={cn(
        "group/event relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 pb-5 last:pb-0",
        props.class,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        class="absolute top-7 bottom-0 left-3.5 w-px bg-border group-last/event:hidden"
      />
      <span class="relative flex size-7 items-center justify-center rounded-full border border-border bg-surface text-text-2 [&_svg]:size-3.5">
        {props.icon}
      </span>
      <div class="flex min-w-0 flex-col gap-0.5 pt-1 text-base text-text-2">
        {props.children}
      </div>
    </li>
  );
}

function TimelineMeta(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="timeline-meta"
      class={cn(
        "m-0 flex flex-wrap items-center gap-x-1.5 text-sm text-text-3 tabular-nums",
        props.class,
      )}
      {...rest}
    />
  );
}

export { Timeline, TimelineItem, TimelineMeta };
