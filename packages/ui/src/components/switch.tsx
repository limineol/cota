import { Switch as SwitchPrimitive } from "@kobalte/core/switch";
import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

type SwitchProps = {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  class?: string;
};

/** A setting that is on or off, ink when on; named by the label around it. */
function Switch(props: SwitchProps) {
  const rest = omit(props, "class", "onCheckedChange");
  return (
    <SwitchPrimitive
      as="span"
      data-slot="switch"
      onChange={(checked: boolean) => props.onCheckedChange?.(checked)}
      class={cn(
        "relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border border-text-3 bg-surface-2 p-px transition-state outline-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text data-checked:border-text data-checked:bg-text data-disabled:cursor-not-allowed data-disabled:opacity-50",
        props.class,
      )}
      {...rest}
    >
      <SwitchPrimitive.Input />
      <SwitchPrimitive.Thumb
        as="span"
        class="size-3 rounded-full bg-text-3 transition-move data-checked:translate-x-3 data-checked:bg-on-text"
      />
    </SwitchPrimitive>
  );
}

/** A switch and its name side by side, pressed anywhere; `count` is written after the name. */
function SwitchField(
  props: SwitchProps & { children: JSX.Element; count?: JSX.Element },
) {
  const rest = omit(props, "class", "children", "count");
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside it is the control
    <label
      data-slot="switch-field"
      class={cn(
        "inline-flex cursor-pointer items-center gap-2 text-sm whitespace-nowrap text-text-2 select-none hover:text-text",
        props.class,
      )}
    >
      <Switch {...rest} />
      <span>
        {props.children}
        {props.count === undefined ? null : (
          <span class="ml-1.5 text-text-3 tabular-nums">{props.count}</span>
        )}
      </span>
    </label>
  );
}

export { Switch, SwitchField };
