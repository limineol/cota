import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/**
 * How far each machine has reported a client's calls to an observed pool:
 * a quiet title, then one line per machine and client. It sits in a pool
 * card's windows slot (`card`) or a pool in full (`detail`).
 */
function ReportedThrough(
  props: ComponentProps<"span"> & { size?: "card" | "detail" },
) {
  const rest = omit(props, "class", "size");
  return (
    <span
      data-slot="reported-through"
      data-size={props.size ?? "card"}
      class={cn(
        "group/through flex min-w-0 flex-col gap-1.5 @min-[640px]/pools:col-span-full data-[size=detail]:gap-2",
        props.class,
      )}
      {...rest}
    />
  );
}

function ReportedThroughTitle(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="reported-through-title"
      class={cn(
        "text-sm text-text-3 group-data-[size=detail]/through:font-medium group-data-[size=detail]/through:text-text-2",
        props.class,
      )}
      {...rest}
    />
  );
}

/** One machine and client: its name, a badge such as Late beside it, and how long ago its through was at the end. */
function ReportedThroughLine(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="reported-through-line"
      class={cn(
        "flex min-w-0 items-center gap-x-2 text-sm whitespace-nowrap tabular-nums group-data-[size=detail]/through:text-base",
        props.class,
      )}
      {...rest}
    />
  );
}

function ReportedThroughName(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="reported-through-name"
      class={cn(
        "min-w-0 truncate font-medium text-text-2 group-data-[size=detail]/through:text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

function ReportedThroughWhen(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="reported-through-when"
      class={cn("ml-auto shrink-0 text-text-3", props.class)}
      {...rest}
    />
  );
}

export {
  ReportedThrough,
  ReportedThroughLine,
  ReportedThroughName,
  ReportedThroughTitle,
  ReportedThroughWhen,
};
