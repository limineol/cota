import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** What is empty, and why, in place of content that has nothing to show. */
function Empty(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="empty"
      class={cn(
        "flex flex-col items-center gap-1 px-4 py-8 text-center",
        props.class,
      )}
      {...rest}
    />
  );
}

function EmptyTitle(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="empty-title"
      class={cn("font-medium text-text", props.class)}
      {...rest}
    />
  );
}

function EmptyDescription(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="empty-description"
      class={cn("max-w-md text-sm text-pretty text-text-3", props.class)}
      {...rest}
    />
  );
}

export { Empty, EmptyDescription, EmptyTitle };
