import { type Hue, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";

/**
 * A hairline as long as `fraction` of its track, from 0 to 1, and never
 * shorter than a few pixels when above nothing: a row's size beside the
 * largest. In a pool's `hue`, or neutral; from the track's `end` under a
 * figure aligned right.
 */
function MagnitudeBar(props: {
  fraction: number;
  hue?: Hue | undefined;
  from?: "start" | "end" | undefined;
  class?: string | undefined;
}) {
  const shown = () => Math.min(1, Math.max(0, props.fraction));
  const fromEnd = () => props.from === "end";
  return (
    <svg
      data-slot="magnitude-bar"
      aria-hidden="true"
      class={cn(
        "block h-0.5 w-full",
        props.hue === undefined
          ? "fill-text-3/60"
          : cn("fill-hue", tintClass[props.hue]),
        props.class,
      )}
    >
      {shown() > 0 ? (
        <>
          <rect
            x={fromEnd() ? "100%" : undefined}
            transform={fromEnd() ? "translate(-4 0)" : undefined}
            width="4"
            height="100%"
            rx="1"
          />
          <rect
            x={fromEnd() ? `${(1 - shown()) * 100}%` : 0}
            width={`${shown() * 100}%`}
            height="100%"
            rx="1"
          />
        </>
      ) : null}
    </svg>
  );
}

export { MagnitudeBar };
