import type { ComponentProps, JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import type { Render } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { ArrowUpRight, ChevronRight } from "./icons.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

const shared =
  "grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-1 text-left leading-snug font-medium text-text";

/**
 * The cause's headline. With `open` given it is a button that opens and
 * closes the whole message, a chevron before it, and is held to two lines
 * while closed; without, it is the whole message, set in line with the
 * headlines that open.
 */
function ErrorCauseTitle(
  props: Omit<ComponentProps<"button">, "type"> & {
    open?: boolean;
    children: JSX.Element;
  },
) {
  const rest = omit(props, "open", "class", "children");
  const headline = () => (
    <span
      class={cn("min-w-0 break-words", props.open === false && "line-clamp-2")}
    >
      {props.children}
    </span>
  );
  return (
    <Show
      when={props.open !== undefined}
      fallback={
        <div data-slot="error-cause-title" class={cn(shared, props.class)}>
          <span />
          {headline()}
        </div>
      }
    >
      <button
        type="button"
        data-slot="error-cause-title"
        aria-expanded={props.open ? "true" : "false"}
        class={cn(
          shared,
          "group/title -mx-1 cursor-pointer rounded-control px-1 decoration-text-3 underline-offset-3 transition-state outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
          props.class,
        )}
        {...rest}
      >
        <ChevronRight
          aria-hidden="true"
          class="mt-0.5 size-4 text-text-3 transition-transform group-aria-expanded/title:rotate-90 motion-reduce:transition-none"
        />
        {headline()}
      </button>
    </Show>
  );
}

/** What the cause is, quietly, on one line that wraps: provider, model, status and error type. */
function ErrorCauseFacts(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="error-cause-facts"
      class={cn(
        "mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-5 text-sm text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * A value of the cause that filters the list by it when pressed; `mark` goes
 * before it, and `action` says what pressing does to assistive technology.
 */
function ErrorCauseValue(
  props: Omit<ComponentProps<"button">, "type"> & {
    mark?: JSX.Element;
    action?: string;
  },
) {
  const rest = omit(props, "mark", "action", "class", "children");
  return (
    <button
      type="button"
      data-slot="error-cause-value"
      class={cn(
        "inline-flex min-w-0 cursor-pointer items-center gap-1.25 rounded-control whitespace-nowrap decoration-text-3 underline-offset-3 transition-state outline-none hover:text-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
        props.class,
      )}
      {...rest}
    >
      {props.action === undefined ? null : (
        <span class="sr-only">{props.action} </span>
      )}
      {props.mark}
      <span class="truncate">{props.children}</span>
    </button>
  );
}

/** A fact that does not filter, such as the status or the error type. */
function ErrorCauseFact(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="error-cause-fact"
      class={cn("whitespace-nowrap tabular-nums", props.class)}
      {...rest}
    />
  );
}

/** The whole message, shown while the cause is open. */
function ErrorCauseDetail(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="error-cause-detail"
      class={cn("mt-1.5 min-w-0 pl-5", props.class)}
      {...rest}
    />
  );
}

/** The way to the cause's latest request: `render` is the link, named by `label` and its tooltip. */
function ErrorCauseLatest(props: { render: Render; label?: string }) {
  const label = () => props.label ?? "Latest request";
  return (
    <Tooltip>
      <TooltipTrigger
        data-slot="error-cause-latest"
        aria-label={label()}
        class="-my-1 inline-flex size-7 items-center justify-center rounded-control text-text-2 transition-state outline-none hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        render={props.render}
      >
        <ArrowUpRight aria-hidden="true" class="size-3.5" />
      </TooltipTrigger>
      <TooltipContent>{label()}</TooltipContent>
    </Tooltip>
  );
}

export {
  ErrorCauseDetail,
  ErrorCauseFact,
  ErrorCauseFacts,
  ErrorCauseLatest,
  ErrorCauseTitle,
  ErrorCauseValue,
};
