import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import type { Hue } from "#lib/hue.ts";
import { cn } from "#lib/utils.ts";
import { MagnitudeBar } from "./magnitude-bar.tsx";

/** The few largest of something, in order, each with its figure and a bar beside the largest. */
function RankList(props: ComponentProps<"ol">) {
  const rest = omit(props, "class");
  return (
    <ol
      data-slot="rank-list"
      class={cn("flex flex-col", props.class)}
      {...rest}
    />
  );
}

function RankItem(props: {
  label: JSX.Element;
  value: JSX.Element;
  fraction: number;
  hue?: Hue | undefined;
  class?: string | undefined;
}) {
  return (
    <li
      data-slot="rank-item"
      class={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 py-1.5 text-base tabular-nums",
        props.class,
      )}
    >
      <span class="min-w-0 truncate text-text">{props.label}</span>
      <span class="text-text-2">{props.value}</span>
      <MagnitudeBar
        fraction={props.fraction}
        hue={props.hue}
        class="col-span-full"
      />
    </li>
  );
}

export { RankItem, RankList };
