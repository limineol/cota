import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** A place held for content still loading, shaped like it by the layout classes it is given. */
function Skeleton(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="skeleton"
      aria-hidden="true"
      class={cn(
        "block h-3 max-w-full rounded-control bg-linear-to-r from-surface-2 via-surface-3 to-surface-2 bg-size-[200%_100%] motion-safe:animate-shimmer",
        props.class,
      )}
      {...rest}
    />
  );
}

export { Skeleton };
