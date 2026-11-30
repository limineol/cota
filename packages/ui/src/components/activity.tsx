import type { ComponentProps } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { cn } from "#lib/utils.ts";

export type ActivityState =
  | "asked"
  | "stalled"
  | "your-turn"
  | "working"
  | "idle";

const dots: Record<ActivityState, string> = {
  asked: "bg-asked",
  stalled: "bg-danger",
  "your-turn": "bg-text-2",
  working: "bg-ok",
  idle: "bg-text-3",
};

const pills: Record<ActivityState, string> = {
  asked: "bg-asked/12 text-text",
  stalled: "bg-danger/12 text-text",
  "your-turn": "bg-surface-2 text-text-2",
  working: "bg-ok/12 text-text",
  idle: "bg-surface-2 text-text-3",
};

/** What a session is doing as a dot: blue asked you, red stalled, ink your turn, green and live working, grey idle. */
function ActivityDot(props: {
  activity: ActivityState;
  class?: string | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="activity-dot"
      class={cn("relative size-2 shrink-0", props.class)}
    >
      <span class={cn("absolute inset-0 rounded-full", dots[props.activity])} />
      <Show when={props.activity === "working"}>
        <span class="absolute inset-0 rounded-full bg-ok motion-safe:animate-live" />
      </Show>
    </span>
  );
}

/** What a session is doing, in words beside its dot, on a tint of its colour when it waits on the owner or works. */
function ActivityBadge(
  props: ComponentProps<"span"> & { activity: ActivityState },
) {
  const rest = omit(props, "class", "activity", "children");
  return (
    <span
      data-slot="activity-badge"
      data-activity={props.activity}
      class={cn(
        "inline-flex h-5.5 shrink-0 items-center gap-1.5 rounded-full pr-2 pl-1.75 text-xs font-medium whitespace-nowrap",
        pills[props.activity],
        props.class,
      )}
      {...rest}
    >
      <ActivityDot activity={props.activity} />
      {props.children}
    </span>
  );
}

/** How many sessions do one thing: the dot and the number, with what they do in words for assistive technology and on hover. */
function ActivityCount(props: {
  activity: ActivityState;
  count: number;
  label: string;
}) {
  return (
    <span
      data-slot="activity-count"
      title={props.label}
      class="inline-flex items-center gap-1.25 text-sm text-text-2 tabular-nums"
    >
      <ActivityDot activity={props.activity} />
      <span aria-hidden="true">{props.count}</span>
      <span class="sr-only">{props.label}</span>
    </span>
  );
}

export { ActivityBadge, ActivityCount, ActivityDot };
