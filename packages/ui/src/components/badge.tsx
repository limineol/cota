import type { ComponentProps } from "@solidjs/web";
import { cva, type VariantProps } from "class-variance-authority";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

const badgeVariants = cva(
  "inline-flex h-5 shrink-0 items-center whitespace-nowrap font-medium tabular-nums",
  {
    variants: {
      variant: {
        outline:
          "rounded-control border border-border-strong px-1.75 text-xs text-text-2",
        danger:
          "rounded-control border border-danger px-1.75 text-xs text-danger",
        live: "gap-1.75 rounded-full bg-ok/12 pr-2 pl-1.75 text-sm text-ok",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  },
);

/**
 * A short label beside a name: a plan, a kind, how a request ended (`danger`
 * only for an error), or, as `live`, something running now, with the one
 * ambient motion the design allows.
 */
function Badge(
  props: ComponentProps<"span"> & VariantProps<typeof badgeVariants>,
) {
  const rest = omit(props, "class", "variant", "children");
  return (
    <span
      data-slot="badge"
      class={cn(
        badgeVariants({ variant: props.variant ?? "outline" }),
        props.class,
      )}
      {...rest}
    >
      {props.variant === "live" ? (
        <span aria-hidden="true" class="relative size-1.5 shrink-0">
          <span class="absolute inset-0 rounded-full bg-ok" />
          <span class="absolute inset-0 rounded-full bg-ok motion-safe:animate-live" />
        </span>
      ) : null}
      {props.children}
    </span>
  );
}

export { Badge, badgeVariants };
