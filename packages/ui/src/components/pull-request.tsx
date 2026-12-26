import type { ComponentProps, JSX } from "@solidjs/web";
import { createSignal, omit, Show } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

export type ChecksState = "passed" | "running" | "failed" | "none" | "unknown";

const dots: Record<ChecksState, string> = {
  passed: "bg-ok",
  running: "bg-progress",
  failed: "bg-danger",
  none: "border border-text-3",
  unknown: "border border-text-3",
};

/** How a pull request's checks stand, as one dot: green passed, amber and live running, red failed, an empty ring with none or none that can be read; `label` says it in words on hover, on keyboard focus and to assistive technology. */
function ChecksDot(props: { state: ChecksState; label: string }) {
  return (
    <Tooltip openDelay={200}>
      <TooltipTrigger
        render={(rendered) => (
          <span
            {...rendered}
            data-slot="checks-dot"
            data-state={props.state}
            tabindex={0}
            class="relative inline-flex size-2 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
          >
            <span
              aria-hidden="true"
              class={cn("absolute inset-0 rounded-full", dots[props.state])}
            />
            <Show when={props.state === "running"}>
              <span
                aria-hidden="true"
                class="absolute inset-0 rounded-full bg-progress motion-safe:animate-live"
              />
            </Show>
            {/* A larger area to hover than the dot itself. */}
            <span aria-hidden="true" class="absolute -inset-2" />
            <span class="sr-only">{props.label}</span>
          </span>
        )}
      />
      <TooltipContent>{props.label}</TooltipContent>
    </Tooltip>
  );
}

/** Lines added in green and removed in red. */
function DiffSize(
  props: ComponentProps<"span"> & { added: string; removed: string },
) {
  const rest = omit(props, "class", "added", "removed");
  return (
    <span
      data-slot="diff-size"
      class={cn(
        "inline-flex gap-1.5 font-mono text-xs whitespace-nowrap tabular-nums",
        props.class,
      )}
      {...rest}
    >
      <span class="text-added">+{props.added}</span>
      <span class="text-removed">−{props.removed}</span>
    </span>
  );
}

/** A pull request's repository and number, as the blue link to it on GitHub. */
function PullRequestLink(props: ComponentProps<"a">) {
  const rest = omit(props, "class");
  return (
    <a
      data-slot="pull-request-link"
      target="_blank"
      rel="noreferrer"
      class={cn(
        "shrink-0 font-mono text-xs text-link tabular-nums underline-offset-3 outline-none hover:underline focus-visible:underline",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Text whose whole is shown in a tooltip while what `render` draws has no room for all of it, or always when it is `shortened` already. */
function WholeText(props: {
  whole: string;
  shortened?: boolean | undefined;
  render: ComponentProps<typeof TooltipTrigger>["render"];
}): JSX.Element {
  const [open, setOpen] = createSignal(false);
  let drawn: HTMLElement | undefined;
  const isCut = () =>
    drawn !== undefined && drawn.scrollWidth > drawn.clientWidth;
  return (
    <Tooltip
      openDelay={300}
      open={open()}
      onOpenChange={(next) =>
        setOpen(next && (props.shortened === true || isCut()))
      }
    >
      <TooltipTrigger
        render={props.render}
        ref={(element: HTMLElement) => {
          drawn = element;
        }}
      />
      <TooltipContent align="start">{props.whole}</TooltipContent>
    </Tooltip>
  );
}

export { ChecksDot, DiffSize, PullRequestLink, WholeText };
