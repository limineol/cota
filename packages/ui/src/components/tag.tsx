import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

/** Tags side by side, wrapping. */
function Tags(props: ComponentProps<"ul">) {
  const rest = omit(props, "class");
  return (
    <ul
      data-slot="tags"
      class={cn(
        "m-0 flex list-none flex-wrap items-center gap-1.5 p-0",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * A value something was made with, as a link given by `render`: its kind
 * (`dimension`), its mark when it has one, and its name.
 */
function Tag(
  props: ComponentProps<"a"> & {
    render?: Render<HTMLAnchorElement> | undefined;
    dimension: JSX.Element;
  },
) {
  const rest = omit(props, "render", "dimension", "class", "children");
  return (
    <li data-slot="tag" class="min-w-0 max-w-full">
      <Rendering
        tag="a"
        render={props.render}
        class={cn(
          "inline-flex h-6.5 max-w-full items-center gap-1.5 rounded-control border border-border bg-surface px-2 text-sm text-text transition-state outline-none hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
          props.class,
        )}
        {...rest}
      >
        <span class="text-text-3">{props.dimension}</span>
        <span class="flex min-w-0 items-center gap-1.25 truncate">
          {props.children}
        </span>
      </Rendering>
    </li>
  );
}

export { Tag, Tags };
