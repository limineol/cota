import { Popover } from "@kobalte/core/popover";
import { createSignal, For, Show } from "solid-js";
import { type Hue, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";
import { ChevronDown } from "./icons.tsx";

export interface HueChoice {
  readonly value: Hue;
  readonly label: string;
}

/** A read-only colour swatch and its label, for contexts where the caller cannot change the hue. */
function HueSwatch(props: { hue: Hue; label: string; class?: string }) {
  return (
    <span
      data-slot="hue-swatch"
      class={cn(
        "inline-flex items-center gap-2 text-sm text-text-2",
        props.class,
      )}
    >
      <span
        aria-hidden="true"
        class={cn("size-3 shrink-0 rounded-block bg-hue", tintClass[props.hue])}
      />
      <span>{props.label}</span>
    </span>
  );
}

/**
 * Curated accessible swatch picker for a pool's hue: opens a popover grid of
 * the ten pool hues, with a reset back to automatic when the owner chose one.
 */
function HuePicker(props: {
  label: string;
  value: Hue;
  chosen: boolean;
  choices: ReadonlyArray<HueChoice>;
  disabled?: boolean;
  onValueChange: (hue: Hue) => void;
  onReset: () => void;
  class?: string;
}) {
  const [open, setOpen] = createSignal(false);
  const currentLabel = () =>
    props.choices.find((choice) => choice.value === props.value)?.label ??
    String(props.value);

  return (
    <Popover
      open={open()}
      onOpenChange={setOpen}
      placement="bottom-start"
      gutter={4}
    >
      <Popover.Trigger
        type="button"
        data-slot="hue-picker"
        disabled={props.disabled}
        title={
          props.chosen
            ? `${currentLabel()} (chosen)`
            : `${currentLabel()} (automatic)`
        }
        class={cn(
          "inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface pr-1.5 pl-2 text-sm font-medium whitespace-nowrap text-text transition-state outline-none select-none hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text disabled:cursor-not-allowed disabled:opacity-50 data-expanded:bg-surface-2",
          props.class,
        )}
      >
        <span
          aria-hidden="true"
          class={cn(
            "size-3 shrink-0 rounded-block bg-hue",
            tintClass[props.value],
          )}
        />
        <span class="sr-only">{props.label}: </span>
        <span>{currentLabel()}</span>
        <ChevronDown class="size-3.5 text-text-3" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          data-slot="hue-picker-content"
          class="isolate z-50 origin-(--kb-popper-content-transform-origin) rounded-panel border border-border-strong bg-surface p-2 text-base text-text outline-none"
        >
          <fieldset class="grid grid-cols-5 gap-1.5 border-0 p-0">
            <legend class="sr-only">{props.label}</legend>
            <For each={props.choices}>
              {(choice) => (
                <button
                  type="button"
                  data-slot="hue-picker-swatch"
                  aria-label={choice.label}
                  aria-pressed={props.value === choice.value ? "true" : "false"}
                  title={choice.label}
                  onClick={() => {
                    props.onValueChange(choice.value);
                    setOpen(false);
                  }}
                  class={cn(
                    "flex size-7 cursor-pointer items-center justify-center rounded-control border transition-state outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
                    props.value === choice.value
                      ? "border-text bg-surface-2"
                      : "border-transparent hover:border-border-strong hover:bg-surface-2",
                  )}
                >
                  <span
                    aria-hidden="true"
                    class={cn(
                      "size-4 rounded-block bg-hue",
                      tintClass[choice.value],
                    )}
                  />
                </button>
              )}
            </For>
          </fieldset>
          <div class="mt-2 border-t border-border pt-1.5">
            <Show
              when={props.chosen}
              fallback={
                <span class="block px-1 text-xs text-text-3">Automatic</span>
              }
            >
              <button
                type="button"
                data-slot="hue-picker-reset"
                onClick={() => {
                  props.onReset();
                  setOpen(false);
                }}
                class="flex h-7 w-full cursor-pointer items-center rounded-control px-1.5 text-sm text-text-2 transition-state outline-none hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
              >
                Reset to automatic
              </button>
            </Show>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover>
  );
}

export { HuePicker, HueSwatch };
