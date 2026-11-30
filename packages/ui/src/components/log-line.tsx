import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/**
 * A line as a program prints it in its log, in mono, in an inset; `refused`
 * when what the owner took from it was not right. The caption says where the
 * log is.
 */
function LogLine(
  props: Omit<ComponentProps<"figure">, "children"> & {
    readonly refused?: boolean;
    readonly caption?: JSX.Element;
    readonly children: JSX.Element;
  },
) {
  const rest = omit(props, "refused", "caption", "class", "children");
  return (
    <figure
      data-slot="log-line"
      class={cn("m-0 flex min-w-0 flex-col gap-2", props.class)}
      {...rest}
    >
      <pre
        data-refused={props.refused ? "" : undefined}
        class="m-0 w-fit max-w-full rounded-panel border border-border bg-surface px-3.5 py-3 font-mono text-sm break-words whitespace-pre-wrap text-text-2 data-refused:border-danger/40"
      >
        {props.children}
      </pre>
      {props.caption === undefined ? null : (
        <figcaption class="m-0 text-sm text-pretty text-text-3">
          {props.caption}
        </figcaption>
      )}
    </figure>
  );
}

/** What a log line prints before its message: the time, the level and the fiber. */
function LogLinePrefix(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="log-line-prefix"
      class={cn("text-text-3", props.class)}
      {...rest}
    />
  );
}

/** The part of a log line the owner looks for. */
function LogLineMark(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="log-line-mark"
      class={cn("font-medium whitespace-nowrap text-text", props.class)}
      {...rest}
    />
  );
}

export { LogLine, LogLineMark, LogLinePrefix };
