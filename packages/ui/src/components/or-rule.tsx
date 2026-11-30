import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

const line = "m-0 h-px flex-1 border-0 bg-border";

/** A rule with "or" in its middle, between two ways to do one thing. */
function OrRule(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="or-rule"
      class={cn("flex items-center gap-3 text-sm text-text-3", props.class)}
      {...rest}
    >
      <hr class={line} />
      or
      <hr class={line} />
    </div>
  );
}

export { OrRule };
