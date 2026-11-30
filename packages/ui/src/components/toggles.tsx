import { ToggleGroup } from "@kobalte/core/toggle-group";
import type { JSX } from "@solidjs/web";
import { For } from "solid-js";
import { cn } from "#lib/utils.ts";

interface ToggleOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly count?: JSX.Element;
}

/**
 * A few settings side by side, each pressed or not on its own, in the shape
 * of a small `segmented`: a pressed option is filled as `segmented`'s chosen
 * one; one not pressed has no ground, is quiet and has its name struck
 * through. Each may carry a count.
 */
function Toggles<T extends string>(props: {
  label: string;
  pressed: ReadonlyArray<T>;
  options: ReadonlyArray<ToggleOption<T>>;
  onPressedChange: (value: T, pressed: boolean) => void;
  class?: string | undefined;
}) {
  return (
    <ToggleGroup
      data-slot="toggles"
      aria-label={props.label}
      multiple
      value={[...props.pressed]}
      onChange={(next: string[]) => {
        for (const option of props.options) {
          const now = next.includes(option.value);
          if (now !== props.pressed.includes(option.value)) {
            props.onPressedChange(option.value, now);
          }
        }
      }}
      class={cn(
        "inline-flex max-w-full shrink-0 gap-0.5 overflow-x-auto rounded-panel border border-border bg-surface p-0.5 [scrollbar-width:none]",
        props.class,
      )}
    >
      <For each={props.options}>
        {(option) => (
          <ToggleGroup.Item
            value={option.value}
            class="group/toggle inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-2 text-sm font-medium whitespace-nowrap text-text-3 transition-state outline-none select-none hover:text-text-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text data-pressed:bg-text data-pressed:text-on-text"
          >
            <span class="line-through decoration-text-3 group-data-pressed/toggle:no-underline">
              {option.label}
            </span>
            {option.count === undefined ? null : (
              <>
                {" "}
                <span class="font-normal tabular-nums">{option.count}</span>
              </>
            )}
          </ToggleGroup.Item>
        )}
      </For>
    </ToggleGroup>
  );
}

export { type ToggleOption, Toggles };
