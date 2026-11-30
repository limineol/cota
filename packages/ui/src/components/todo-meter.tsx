import { For } from "solid-js";
import { cn } from "#lib/utils.ts";

const most = 10;

/** The blocks of a meter of todos: one a todo up to ten, and ten filled in proportion beyond. */
const blocksOf = (ticked: number, all: number) => {
  if (all <= most) {
    return Array.from({ length: all }, (_, at) => (at < ticked ? 1 : 0));
  }
  const filled = Math.floor((ticked / all) * most);
  return Array.from({ length: most }, (_, at) => (at < filled ? 1 : 0));
};

const sizes = {
  sm: "h-2.5 w-1.25",
  md: "h-3.5 w-2",
};

/**
 * Todos ticked of all, as blocks that can be counted with the figure beside
 * them: violet as they are ticked, green when all are.
 */
function TodoMeter(props: {
  ticked: number;
  all: number;
  label: string;
  size?: keyof typeof sizes;
  class?: string | undefined;
}) {
  const complete = () => props.all > 0 && props.ticked === props.all;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <meter> renders none of its children, and the blocks are drawn as its children
    <span
      data-slot="todo-meter"
      role="meter"
      aria-label={props.label}
      aria-valuemin={0}
      aria-valuemax={props.all}
      aria-valuenow={props.ticked}
      aria-valuetext={`${props.ticked} of ${props.all}`}
      class={cn("inline-flex items-center gap-2", props.class)}
    >
      <span aria-hidden="true" class="flex items-center gap-0.5">
        <For each={blocksOf(props.ticked, props.all)} keyed={false}>
          {(block) => (
            <span
              class={cn(
                "rounded-block",
                sizes[props.size ?? "sm"],
                block() === 1
                  ? complete()
                    ? "bg-ok"
                    : "bg-done"
                  : "bg-surface-3",
              )}
            />
          )}
        </For>
      </span>
      <span
        aria-hidden="true"
        class="text-sm whitespace-nowrap text-text-2 tabular-nums"
      >
        {props.ticked}/{props.all}
      </span>
    </span>
  );
}

export { TodoMeter };
