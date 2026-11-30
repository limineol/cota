import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

/**
 * Links to the views of one screen side by side, the current one filled as a
 * segmented control's choice is; scrolls sideways when they do not fit.
 */
function Switcher(props: ComponentProps<"nav">) {
  const rest = omit(props, "class");
  return (
    <nav
      data-slot="switcher"
      class={cn(
        "flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-panel border border-border bg-surface p-0.5 [scrollbar-width:none]",
        props.class,
      )}
      {...rest}
    />
  );
}

/** One view, a link given by `render`; `current` marks the view shown. */
function SwitcherItem(
  props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & {
    render?: Render<HTMLAnchorElement> | undefined;
    current: boolean;
  },
) {
  const rest = omit(props, "render", "current", "class");
  return (
    <Rendering
      tag="a"
      render={props.render}
      class={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.75 rounded-control px-2.75 font-medium whitespace-nowrap text-text-2 transition-state outline-none hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text aria-[current=page]:bg-text aria-[current=page]:text-on-text",
        props.class,
      )}
      aria-current={props.current ? "page" : undefined}
      {...rest}
    />
  );
}

export { Switcher, SwitcherItem };
