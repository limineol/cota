import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** What each colour of a chart stands for, as a wrapping row of entries. */
function Legend(props: ComponentProps<"ul">) {
  const rest = omit(props, "class");
  return (
    <ul
      data-slot="legend"
      class={cn(
        "mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-text-2",
        props.class,
      )}
      {...rest}
    />
  );
}

/** One entry: its mark or swatch, then its name. */
function LegendItem(props: ComponentProps<"li">) {
  const rest = omit(props, "class");
  return (
    <li
      data-slot="legend-item"
      class={cn("inline-flex min-w-0 items-center gap-1.5", props.class)}
      {...rest}
    />
  );
}

export { Legend, LegendItem };
