import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { ChevronLeft } from "./icons.tsx";

/** A link back to the screen this one was opened from, above its title; the link is given by `render`. */
function BackLink(
  props: ComponentProps<"a"> & {
    render?: Render<HTMLAnchorElement> | undefined;
  },
) {
  const rest = omit(props, "render", "class", "children");
  return (
    <Rendering
      tag="a"
      render={props.render}
      class={cn(
        "mb-4 inline-flex items-center gap-1 rounded-control text-sm text-text-2 transition-state outline-none hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
        props.class,
      )}
      {...rest}
    >
      <ChevronLeft aria-hidden="true" class="size-3.5" />
      {props.children}
    </Rendering>
  );
}

export { BackLink };
