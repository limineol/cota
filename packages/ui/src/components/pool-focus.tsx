import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/**
 * One pool in full: a head of its name, plan and state, then its windows
 * beside its figures, then its lists. The columns stack when the card is
 * narrow.
 */
function PoolFocus(props: ComponentProps<"article">) {
  const rest = omit(props, "class");
  return (
    <article
      data-slot="pool-focus"
      class={cn(
        "@container/focus grid gap-5.5 rounded-card border border-border bg-surface p-4 text-text [--meter-ring:var(--surface)] wide:px-6 wide:py-5.5",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusHead(props: ComponentProps<"header">) {
  const rest = omit(props, "class");
  return (
    <header
      data-slot="pool-focus-head"
      class={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The mark, the name, the plan's badge and what kind of pool it is, on one line. */
function PoolFocusTitle(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="pool-focus-title"
      class={cn("flex min-w-0 flex-wrap items-center gap-2.5", props.class)}
      {...rest}
    />
  );
}

function PoolFocusName(props: ComponentProps<"h2">) {
  const rest = omit(props, "class");
  return (
    <h2
      data-slot="pool-focus-name"
      class={cn(
        "min-w-0 truncate text-[19px] font-semibold tracking-tight wide:text-2xl",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusMeta(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="pool-focus-meta"
      class={cn(
        "inline-flex items-center gap-2 text-sm text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusState(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="pool-focus-state"
      class={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-text-2 tabular-nums",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Why the pool's quota could not be read, with an icon in amber. */
function PoolFocusProblem(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="pool-focus-problem"
      class={cn(
        "-mt-2 flex items-start gap-1.75 text-sm text-pretty text-text-2 [&>svg]:mt-0.5 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-warn",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusBody(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="pool-focus-body"
      class={cn(
        "grid gap-6 @min-[960px]/focus:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @min-[960px]/focus:gap-9",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusWindows(props: ComponentProps<"section">) {
  const rest = omit(props, "class");
  return (
    <section
      data-slot="pool-focus-windows"
      class={cn("grid content-start gap-6", props.class)}
      {...rest}
    />
  );
}

/** A sentence in place of the windows, saying why there are none. */
function PoolFocusNote(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="pool-focus-note"
      class={cn("text-base text-pretty text-text-2", props.class)}
      {...rest}
    />
  );
}

function PoolFocusUsage(props: ComponentProps<"section">) {
  const rest = omit(props, "class");
  return (
    <section
      data-slot="pool-focus-usage"
      class={cn(
        "grid grid-cols-2 content-start gap-4 border-t border-border pt-5 @min-[960px]/focus:gap-6 @min-[960px]/focus:border-t-0 @min-[960px]/focus:border-l @min-[960px]/focus:pt-0 @min-[960px]/focus:pl-9",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusLists(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="pool-focus-lists"
      class={cn(
        "grid gap-5 border-t border-border pt-4.5 @min-[720px]/focus:grid-cols-2 @min-[720px]/focus:gap-9",
        props.class,
      )}
      {...rest}
    />
  );
}

function PoolFocusSubheading(props: ComponentProps<"h3">) {
  const rest = omit(props, "class");
  return (
    <h3
      data-slot="pool-focus-subheading"
      class={cn("mb-1.5 text-sm font-medium text-text-2", props.class)}
      {...rest}
    />
  );
}

export {
  PoolFocus,
  PoolFocusBody,
  PoolFocusHead,
  PoolFocusLists,
  PoolFocusMeta,
  PoolFocusName,
  PoolFocusNote,
  PoolFocusProblem,
  PoolFocusState,
  PoolFocusSubheading,
  PoolFocusTitle,
  PoolFocusUsage,
  PoolFocusWindows,
};
