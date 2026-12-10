import type { JSX } from "@solidjs/web";
import { type Hue, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";
import { Monitor } from "./icons.tsx";

const sizes = {
  sm: "size-3.5",
  md: "size-5",
  lg: "size-6",
};

/**
 * A pool's mark in its hue: the glyph given, drawn in `currentColor`, or a
 * computer monitor icon when the pool has no provider logo. Decorative unless
 * it has a `label`.
 */
function PoolMark(props: {
  hue: Hue;
  name?: string;
  glyph?: JSX.Element;
  label?: string;
  size?: keyof typeof sizes;
  class?: string;
}) {
  return (
    <span
      data-slot="pool-mark"
      {...(props.label === undefined
        ? { "aria-hidden": "true" }
        : { role: "img", "aria-label": props.label })}
      class={cn(
        "inline-flex shrink-0 text-hue [&>svg]:size-full",
        tintClass[props.hue],
        sizes[props.size ?? "sm"],
        props.class,
      )}
    >
      {props.glyph ?? <Monitor />}
    </span>
  );
}

export { PoolMark };
