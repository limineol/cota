import type { JSX } from "@solidjs/web";
import { For, Repeat, Show } from "solid-js";
import { type Tint, tintClass } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";

interface MixPart {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly share: string;
  readonly blocks: number;
  readonly tint: Tint;
}

/**
 * The parts of a total as a run of blocks, each part's `blocks` in its tint,
 * with a legend of each part's label, value and share. A mix of no blocks
 * shows `empty`.
 */
function BlockMix(props: {
  parts: ReadonlyArray<MixPart>;
  label: string;
  empty: JSX.Element;
  class?: string;
}) {
  const drawn = () => props.parts.reduce((sum, part) => sum + part.blocks, 0);
  return (
    <Show
      when={drawn() > 0}
      fallback={
        <div data-slot="block-mix" class={cn("text-text-2", props.class)}>
          {props.empty}
        </div>
      }
    >
      <div data-slot="block-mix" class={cn("@container", props.class)}>
        <div
          role="img"
          aria-label={`${props.label}: ${props.parts.map((part) => `${part.label} ${part.value}, ${part.share}`).join("; ")}`}
          class="grid max-w-[980px] grid-cols-50 gap-[3px] @max-md:grid-cols-25"
        >
          <For each={props.parts}>
            {(part) => (
              <Repeat count={part.blocks}>
                {() => (
                  <span
                    class={cn(
                      "aspect-square rounded-block bg-hue",
                      tintClass[part.tint],
                    )}
                  />
                )}
              </Repeat>
            )}
          </For>
        </div>
        <ul class="mt-3 flex flex-wrap gap-x-[22px] gap-y-1.5 text-sm">
          <For each={props.parts}>
            {(part) => (
              <li class="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  class={cn(
                    "size-2 shrink-0 rounded-block bg-hue",
                    tintClass[part.tint],
                  )}
                />
                <span class="text-text-2">{part.label}</span>
                <span class="font-medium text-text tabular-nums">
                  {part.value}
                </span>
                <span class="text-text-3 tabular-nums">{part.share}</span>
              </li>
            )}
          </For>
        </ul>
      </div>
    </Show>
  );
}

export { BlockMix, type MixPart };
