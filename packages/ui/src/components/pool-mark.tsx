import type { JSX } from "@solidjs/web";
import { type Hue, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";

const sizes = {
  sm: "size-3.5",
  md: "size-5",
  lg: "size-6",
};

/**
 * A pool's mark in its hue: the glyph given, drawn in `currentColor`, or the
 * pool's initial in a rounded square. Decorative unless it has a `label`.
 */
function PoolMark(props: {
  hue: Hue;
  name: string;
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
      {props.glyph ?? (
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
          <rect
            x="0.75"
            y="0.75"
            width="14.5"
            height="14.5"
            rx="4"
            fill="none"
            stroke="currentColor"
            stroke-width={1.5}
          />
          <text
            x="8"
            y="11.6"
            text-anchor="middle"
            font-size="9.5"
            font-weight={700}
          >
            {Array.from(props.name.trim())[0]?.toUpperCase() ?? ""}
          </text>
        </svg>
      )}
    </span>
  );
}

export { PoolMark };
