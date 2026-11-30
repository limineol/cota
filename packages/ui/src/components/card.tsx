import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

const sizes = {
  default: "gap-5 p-6",
  compact: "gap-3 p-3.5 wide:px-5 wide:py-4.5",
};

/** A panel on `surface`; `compact` for one of several panels in a section. */
function Card(
  props: ComponentProps<"div"> & { size?: keyof typeof sizes | undefined },
) {
  const rest = omit(props, "class", "size");
  return (
    <div
      data-slot="card"
      class={cn(
        "flex min-w-0 flex-col rounded-card border border-border bg-surface text-text",
        sizes[props.size ?? "default"],
        props.class,
      )}
      {...rest}
    />
  );
}

function CardHeader(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="card-header"
      class={cn("flex flex-col gap-0.5", props.class)}
      {...rest}
    />
  );
}

/** A card's title, an `h2` unless `render` gives another heading. */
function CardTitle(
  props: ComponentProps<"h2"> & {
    render?: Render<HTMLHeadingElement> | undefined;
  },
) {
  const rest = omit(props, "render", "class");
  return (
    <Rendering
      tag="h2"
      render={props.render}
      class={cn("text-xl font-semibold tracking-tight text-text", props.class)}
      {...rest}
    />
  );
}

function CardDescription(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="card-description"
      class={cn("text-sm text-text-3", props.class)}
      {...rest}
    />
  );
}

function CardContent(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="card-content"
      class={cn("flex flex-col gap-4", props.class)}
      {...rest}
    />
  );
}

export { Card, CardContent, CardDescription, CardHeader, CardTitle };
