import type { ComponentProps } from "@solidjs/web";
import { cva, type VariantProps } from "class-variance-authority";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

const variants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-control border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-state outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-text text-on-text hover:bg-text-2",
        outline:
          "border-border-strong bg-surface text-text hover:bg-surface-2 aria-expanded:bg-surface-2",
        ghost: "text-text hover:bg-surface-2 aria-expanded:bg-surface-2",
        danger:
          "border-border-strong bg-surface text-danger hover:border-danger hover:bg-surface-2",
      },
      size: {
        default:
          "h-8 gap-1.5 px-3 text-base has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        sm: "h-7 gap-1 px-2.5 text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        icon: "size-8",
        "icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

/** A button's classes, merged so a variant's border and colour win over the base's, for a link drawn as a button. */
const buttonVariants = (
  asked: VariantProps<typeof variants>,
  ...more: Parameters<typeof cn>
) => cn(variants(asked), ...more);

function Button(
  props: ComponentProps<"button"> & VariantProps<typeof variants>,
) {
  const rest = omit(props, "class", "variant", "size");
  return (
    <button
      type="button"
      data-slot="button"
      class={buttonVariants(
        { variant: props.variant ?? "default", size: props.size ?? "default" },
        props.class,
      )}
      {...rest}
    />
  );
}

export { Button, buttonVariants };
