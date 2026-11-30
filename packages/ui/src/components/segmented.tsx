import { RadioGroup } from "@kobalte/core/radio-group";
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: JSX.Element;
}

const optionClass =
  "inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-control px-2.5 font-medium whitespace-nowrap text-text-2 transition-state outline-none select-none hover:text-text has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-text data-checked:bg-text data-checked:text-on-text [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0";

/**
 * One of a few options, side by side or stacked. With `iconOnly`, each option
 * shows its icon, and its label names it for screen readers and in a tooltip.
 * `sm` is a smaller control for a panel, which scrolls sideways when its
 * options do not fit; `xs` is smaller still, unbordered on `surface-2`, for
 * the end of a field.
 */
function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onValueChange: (value: T) => void;
  iconOnly?: boolean | undefined;
  orientation?: "horizontal" | "vertical" | undefined;
  size?: "default" | "sm" | "xs" | undefined;
  class?: string | undefined;
}) {
  const size = () => props.size ?? "default";
  const vertical = () => props.orientation === "vertical";
  return (
    <RadioGroup
      data-slot="segmented"
      aria-label={props.label}
      orientation={props.orientation ?? "horizontal"}
      value={props.value}
      onChange={(next: string) => {
        const option = props.options.find((each) => each.value === next);
        if (option !== undefined) props.onValueChange(option.value);
      }}
      onFocusIn={(event) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        /* Focus lands on Kobalte's visually hidden radio, so the option it belongs to is brought into view, as focusing the option itself would. */
        event.target.parentElement?.scrollIntoView({
          block: "nearest",
          inline: "nearest",
        });
      }}
      class={cn(
        "inline-flex max-w-full gap-0.5 rounded-panel border border-border bg-surface p-0.5",
        vertical() && "flex-col",
        size() !== "default" &&
          "shrink-0 overflow-x-auto [scrollbar-width:none]",
        size() === "xs" && "rounded-control border-0 bg-surface-2",
        props.class,
      )}
    >
      <For each={props.options}>
        {(option) => (
          <Show
            when={props.iconOnly}
            fallback={
              // biome-ignore lint/a11y/useValidAriaRole: Kobalte gives an item the role group, which a label may not carry; undefined removes it, so the label names its radio
              <RadioGroup.Item
                as="label"
                role={undefined}
                value={option.value}
                class={cn(
                  optionClass,
                  size() === "sm" &&
                    "h-6 px-2 text-sm has-focus-visible:-outline-offset-2",
                  size() === "xs" &&
                    "h-5 rounded-block px-1.5 text-sm has-focus-visible:-outline-offset-2",
                )}
              >
                <RadioGroup.ItemInput />
                {option.icon}
                {option.label}
              </RadioGroup.Item>
            }
          >
            <RadioGroup.Item
              value={option.value}
              class={cn(optionClass, "w-7 px-0")}
            >
              <Tooltip>
                <TooltipTrigger
                  render={(rendered) => (
                    // biome-ignore lint/a11y/noLabelWithoutControl: Kobalte's ItemInput inside it is the radio; the tooltip opens on the label's own focus, so the radio's keyboard focus is passed on to it, as a tooltip opens on focus only from the keyboard
                    <label
                      {...rendered}
                      class="flex size-full cursor-pointer items-center justify-center"
                      onFocusIn={(event) => {
                        if (
                          event.target instanceof Element &&
                          event.target.matches(":focus-visible")
                        ) {
                          event.currentTarget.dispatchEvent(
                            new FocusEvent("focus", {
                              relatedTarget: event.relatedTarget,
                            }),
                          );
                        }
                      }}
                      onFocusOut={(event) =>
                        event.currentTarget.dispatchEvent(
                          new FocusEvent("blur", {
                            relatedTarget: event.relatedTarget,
                          }),
                        )
                      }
                    >
                      <RadioGroup.ItemInput aria-label={option.label} />
                      {option.icon}
                    </label>
                  )}
                />
                <TooltipContent side={vertical() ? "right" : "top"}>
                  {option.label}
                </TooltipContent>
              </Tooltip>
            </RadioGroup.Item>
          </Show>
        )}
      </For>
    </RadioGroup>
  );
}

export { Segmented, type SegmentedOption };
