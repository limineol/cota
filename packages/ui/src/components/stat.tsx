import type { ComponentProps, JSX } from "@solidjs/web";
import { cva, type VariantProps } from "class-variance-authority";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

const statVariants = cva("flex min-w-0 flex-col", {
  variants: {
    variant: {
      plain: "gap-1.5",
      tile: "gap-1 rounded-card border border-border bg-surface px-4 py-3.5",
      panel:
        "gap-1.5 rounded-card border border-border bg-surface p-3.5 wide:px-5 wide:py-4.5",
    },
  },
  defaultVariants: {
    variant: "plain",
  },
});

/**
 * A figure with its label, as a tile among others, a panel of its own, or
 * plain inside a card. Given a link by `render`, the whole figure leads where
 * its figure is listed, and shows so on hover and focus.
 */
function Stat(
  props: JSX.HTMLAttributes<HTMLElement> &
    VariantProps<typeof statVariants> & { render?: Render | undefined },
) {
  const rest = omit(props, "render", "class", "variant");
  return (
    <Rendering
      tag="div"
      render={props.render}
      class={cn(
        statVariants({ variant: props.variant ?? "plain" }),
        props.render !== undefined &&
          "group/stat cursor-pointer transition-state outline-none hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
        props.class,
      )}
      {...rest}
      data-slot="stat"
    />
  );
}

/** The figure's name; an icon in it, such as the arrow of a figure that is a link, is set small and quiet. */
function StatLabel(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="stat-label"
      class={cn(
        "flex items-center gap-1 text-sm text-text-2 group-hover/stat:text-text [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

const valueVariants = cva(
  "flex min-w-0 flex-wrap items-baseline gap-x-2 tabular-nums",
  {
    variants: {
      size: {
        md: "text-2xl leading-tight font-medium tracking-tight",
        lg: "text-[24px] leading-none font-medium tracking-tighter wide:text-[30px]",
        xl: "text-3xl leading-none font-semibold tracking-tighter wide:text-4xl",
      },
      tone: {
        default: "text-text",
        danger: "text-danger",
      },
    },
    defaultVariants: {
      size: "md",
      tone: "default",
    },
  },
);

/** The figure itself, with its unit and delta as children beside it. */
function StatValue(
  props: ComponentProps<"div"> & VariantProps<typeof valueVariants>,
) {
  const rest = omit(props, "class", "size", "tone");
  return (
    <div
      data-slot="stat-value"
      class={cn(
        valueVariants({
          size: props.size ?? "md",
          tone: props.tone ?? "default",
        }),
        props.class,
      )}
      {...rest}
    />
  );
}

function StatUnit(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="stat-unit"
      class={cn(
        "text-sm font-normal tracking-normal text-text-3 wide:text-base",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * How the figure changed since the window before, as `delta` writes it: up or
 * down in `text-2`, no change in `text-3`, and in red when up is worse.
 */
function StatDelta(
  props: ComponentProps<"span"> & {
    direction: "up" | "down" | "none";
    worse?: boolean | undefined;
  },
) {
  const rest = omit(props, "class", "direction", "worse");
  return (
    <span
      data-slot="stat-delta"
      data-direction={props.direction}
      class={cn(
        "text-xs font-medium tracking-normal whitespace-nowrap text-text-2 tabular-nums data-[direction=none]:font-normal data-[direction=none]:text-text-3",
        props.worse && props.direction === "up" && "text-danger",
        props.class,
      )}
      {...rest}
    />
  );
}

/** A line under the figure; its `strong` parts read as figures. */
function StatMeta(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="stat-meta"
      class={cn(
        "text-sm text-text-3 tabular-nums [&_strong]:font-medium [&_strong]:text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

function StatNote(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="stat-note"
      class={cn("text-xs text-text-3 tabular-nums", props.class)}
      {...rest}
    />
  );
}

export { Stat, StatDelta, StatLabel, StatMeta, StatNote, StatUnit, StatValue };
