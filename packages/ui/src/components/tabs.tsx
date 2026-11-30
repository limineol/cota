import type { ComponentProps, JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

/**
 * The parts of one subject as links over a rule, the open one underlined in
 * ink; the open part is in the URL, so each is a link and not a button. It
 * scrolls sideways when the links do not fit. `end` holds what acts on the
 * open part, at the rule's right end, or under the links at the left when
 * the row is narrower than 672px.
 */
function Tabs(props: ComponentProps<"nav"> & { end?: JSX.Element }) {
  const rest = omit(props, "end", "class");
  const links = (withEnd: boolean) => (
    <nav
      data-slot="tabs"
      class={cn(
        "flex max-w-full gap-5 overflow-x-auto border-b border-border [scrollbar-width:none]",
        withEnd ? "@2xl/tabs:-mb-px @2xl/tabs:min-w-0" : props.class,
      )}
      {...rest}
    />
  );
  return (
    <Show when={props.end !== undefined} fallback={links(false)}>
      <div data-slot="tabs-row" class={cn("@container/tabs", props.class)}>
        <div class="flex flex-col gap-3 @2xl/tabs:flex-row @2xl/tabs:items-center @2xl/tabs:justify-between @2xl/tabs:gap-4 @2xl/tabs:border-b @2xl/tabs:border-border">
          {links(true)}
          <div data-slot="tabs-end" class="flex min-w-0 items-center">
            {props.end}
          </div>
        </div>
      </div>
    </Show>
  );
}

/** One part, a link given by `render`; `current` marks the part shown, and `count` is how many things it holds. */
function TabsItem(
  props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & {
    render?: Render<HTMLAnchorElement> | undefined;
    current: boolean;
    count?: JSX.Element;
  },
) {
  const rest = omit(props, "render", "current", "count", "class", "children");
  return (
    <Rendering
      tag="a"
      render={props.render}
      class={cn(
        "-mb-px inline-flex h-9 shrink-0 items-center gap-1.5 border-b-2 border-transparent font-medium whitespace-nowrap text-text-2 transition-state outline-none hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text aria-[current=page]:border-text aria-[current=page]:text-text",
        props.class,
      )}
      aria-current={props.current ? "page" : undefined}
      {...rest}
    >
      {props.children}
      {props.count === undefined ? null : (
        <span class="font-normal text-text-3 tabular-nums">{props.count}</span>
      )}
    </Rendering>
  );
}

export { Tabs, TabsItem };
