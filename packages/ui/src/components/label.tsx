import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

function Label(props: ComponentProps<"label">) {
  const rest = omit(props, "class");
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the caller gives for or wraps the control
    <label
      data-slot="label"
      class={cn(
        "flex items-center gap-2 text-sm font-medium text-text-2 select-none",
        props.class,
      )}
      {...rest}
    />
  );
}

export { Label };
