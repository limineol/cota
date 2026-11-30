import { For } from "solid-js";
import { cn } from "#lib/utils.ts";

const lit: ReadonlyArray<boolean> = [
  false,
  true,
  false,
  false,
  true,
  false,
  true,
  false,
  false,
  false,
  false,
  true,
  true,
  true,
  false,
  true,
];

const sizes = {
  md: "size-5",
  lg: "size-7",
};

/** Cota's mark: a 4×4 pavement whose lit stones trace one crest of a wave. Decorative. */
function Mark(props: { size?: keyof typeof sizes; class?: string }) {
  return (
    <svg
      data-slot="mark"
      aria-hidden="true"
      viewBox="0 0 20 20"
      class={cn("shrink-0", sizes[props.size ?? "md"], props.class)}
    >
      <For each={lit}>
        {(on, index) => (
          <rect
            x={(index() % 4) * 5 + 0.5}
            y={Math.floor(index() / 4) * 5 + 0.5}
            width={3.5}
            height={3.5}
            rx={1}
            class={on ? "fill-text" : "fill-border-strong"}
          />
        )}
      </For>
    </svg>
  );
}

export { Mark };
