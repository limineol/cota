import { Match, Show, Switch } from "solid-js";
import { cn } from "#lib/utils.ts";

export type TaskState = "todo" | "in-progress" | "done" | "dropped";

/**
 * A task's status as a mark, named by `label`, or hidden from assistive
 * technology without one where its word stands beside it: an empty ring to do, a ring
 * half filled in progress, a filled check done, and a grey cross dropped;
 * `lg` beside a page's title.
 */
function TaskStatus(props: {
  status: TaskState;
  label?: string | undefined;
  size?: "sm" | "lg";
  class?: string | undefined;
}) {
  return (
    <svg
      data-slot="task-status"
      data-status={props.status}
      role={props.label === undefined ? undefined : "img"}
      aria-label={props.label}
      aria-hidden={props.label === undefined ? "true" : undefined}
      viewBox="0 0 16 16"
      class={cn(
        "shrink-0",
        props.size === "lg" ? "size-6" : "size-3.5",
        props.class,
      )}
    >
      <Show when={props.label}>{(label) => <title>{label()}</title>}</Show>
      <Switch>
        <Match when={props.status === "todo"}>
          <circle
            cx="8"
            cy="8"
            r="6.25"
            fill="none"
            stroke-width="1.5"
            class="stroke-text-3"
          />
        </Match>
        <Match when={props.status === "in-progress"}>
          <circle
            cx="8"
            cy="8"
            r="6.25"
            fill="none"
            stroke-width="1.5"
            class="stroke-progress"
          />
          <path d="M8 4a4 4 0 0 1 0 8z" class="fill-progress" />
        </Match>
        <Match when={props.status === "done"}>
          <circle cx="8" cy="8" r="7" class="fill-done" />
          <path
            d="m5 8.25 2 2 4-4.25"
            fill="none"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="stroke-surface"
          />
        </Match>
        <Match when={props.status === "dropped"}>
          <circle cx="8" cy="8" r="7" class="fill-text-3" />
          <path
            d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5"
            fill="none"
            stroke-width="1.6"
            stroke-linecap="round"
            class="stroke-surface"
          />
        </Match>
      </Switch>
    </svg>
  );
}

export { TaskStatus };
