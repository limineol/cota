import { Checkbox as CheckboxPrimitive } from "@kobalte/core/checkbox";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Check } from "./icons.tsx";

type CheckboxProps = {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  class?: string;
};

/** A box that is ticked or not, ink when ticked; named by the label around it. */
function Checkbox(props: CheckboxProps) {
  const rest = omit(props, "class", "onCheckedChange");
  return (
    <CheckboxPrimitive
      as="span"
      data-slot="checkbox"
      onChange={(checked: boolean) => props.onCheckedChange?.(checked)}
      class={cn(
        "relative inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-text-3 bg-surface text-on-text transition-state outline-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text data-checked:border-text data-checked:bg-text data-disabled:cursor-not-allowed data-disabled:opacity-50",
        props.class,
      )}
      {...rest}
    >
      <CheckboxPrimitive.Input />
      <CheckboxPrimitive.Indicator as="span" class="flex">
        <Check class="size-2.5" stroke-width={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive>
  );
}

export { Checkbox };
