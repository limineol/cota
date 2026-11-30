import { For } from "solid-js";
import { type Hue, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";

type Severity = "normal" | "near" | "full";

const fills: Record<Severity, { block: string; part: string }> = {
  normal: { block: "bg-hue", part: "fill-hue" },
  near: { block: "bg-warn", part: "fill-warn" },
  full: { block: "bg-danger", part: "fill-danger" },
};

const sizes = {
  card: { row: "gap-0.5", block: "h-2" },
  detail: { row: "gap-[3px]", block: "h-3.5" },
};

/**
 * A quota window as twenty blocks, each filled from 0 to 1 as `blocks` says,
 * with the pace marker at `pace` along the track.
 */
function BlockMeter(props: {
  blocks: ReadonlyArray<number>;
  pace: number | null;
  severity: Severity;
  hue: Hue;
  label: string;
  valueText: string;
  size?: keyof typeof sizes;
  class?: string;
}) {
  const fill = () => fills[props.severity];
  const size = () => sizes[props.size ?? "card"];
  const used = () => props.blocks.reduce((sum, block) => sum + block, 0) * 5;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <meter> renders none of its children, and the blocks are drawn as its children
    <div
      data-slot="block-meter"
      role="meter"
      aria-label={props.label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(used())}
      aria-valuetext={props.valueText}
      class={cn("relative", tintClass[props.hue], props.class)}
    >
      <div class={cn("grid grid-cols-20", size().row)}>
        <For each={props.blocks} keyed={false}>
          {(block) => (
            <span
              class={cn(
                "relative overflow-hidden rounded-block",
                size().block,
                block() === 1 ? fill().block : "bg-hue-track",
              )}
            >
              {block() > 0 && block() < 1 ? (
                <svg aria-hidden="true" class="absolute inset-0 size-full">
                  <rect
                    width={`${block() * 100}%`}
                    height="100%"
                    class={fill().part}
                  />
                  <rect width="2" height="100%" class={fill().part} />
                </svg>
              ) : null}
            </span>
          )}
        </For>
      </div>
      {props.pace === null ? null : (
        <svg
          aria-hidden="true"
          class="pointer-events-none absolute top-[-3px] left-0 h-[calc(100%+6px)] w-full overflow-visible"
        >
          <rect
            x={`${props.pace * 100}%`}
            width="6"
            height="100%"
            rx="3"
            transform="translate(-3 0)"
            class="fill-[var(--meter-ring,var(--surface))]"
          />
          <rect
            x={`${props.pace * 100}%`}
            width="2"
            height="100%"
            rx="1"
            transform="translate(-1 0)"
            class="fill-text"
          />
        </svg>
      )}
    </div>
  );
}

export { BlockMeter };
