import type { ComponentProps, JSX } from "@solidjs/web";
import { createUniqueId, omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { ChevronRight } from "./icons.tsx";
import { Skeleton } from "./skeleton.tsx";

/** A conversation's entries, one under another; each renders only once it nears the screen. */
function Transcript(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="transcript"
      class={cn(
        "flex min-w-0 flex-col gap-1.5 [&>*]:[contain-intrinsic-size:auto_2.75rem] [&>*]:[content-visibility:auto]",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * What a participant said, under its role: a user's as a filled block, an
 * assistant's as bare text on the ground.
 */
function TranscriptMessage(
  props: ComponentProps<"section"> & {
    from: "user" | "assistant";
    label: JSX.Element;
  },
) {
  const rest = omit(props, "from", "label", "class", "children");
  return (
    <section
      data-slot="transcript-message"
      data-from={props.from}
      class={cn(
        "flex min-w-0 flex-col gap-2 px-4.5",
        props.from === "user"
          ? "my-1 rounded-panel border border-border-strong bg-surface-2 py-3.5"
          : "py-2",
        props.class,
      )}
      {...rest}
    >
      <header
        class={cn(
          "text-xs font-semibold",
          props.from === "user" ? "text-text" : "text-text-2",
        )}
      >
        {props.label}
      </header>
      {props.children}
    </section>
  );
}

/**
 * A quiet row that opens on click: a tool call, reasoning, a system message,
 * a reminder, an image or what the dashboard cannot read. Closed, it is one
 * line of its `label`, a `preview` and a `meta`; `danger` marks a failure.
 */
function TranscriptRow(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon?: JSX.Element;
  label: JSX.Element;
  preview?: JSX.Element;
  mono?: boolean;
  meta?: JSX.Element;
  tone?: "danger";
  class?: string;
  children: JSX.Element;
}) {
  const detail = createUniqueId();
  return (
    <div
      data-slot="transcript-row"
      data-open={props.open ? "" : undefined}
      data-tone={props.tone}
      class={cn(
        "group/row min-w-0 rounded-panel border border-transparent transition-state data-open:border-border data-open:bg-surface",
        props.class,
      )}
    >
      <button
        type="button"
        aria-expanded={props.open ? "true" : "false"}
        aria-controls={props.open ? detail : undefined}
        onClick={() => props.onOpenChange(!props.open)}
        class="grid min-h-8 w-full cursor-pointer grid-cols-[auto_auto_auto_minmax(0,1fr)_auto] items-center gap-2 rounded-panel px-3 py-1.5 text-left text-sm text-text-2 transition-state outline-none hover:bg-surface hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text group-data-open/row:hover:bg-transparent [&_svg]:size-3.5 [&_svg]:shrink-0"
      >
        <ChevronRight
          aria-hidden="true"
          class="text-text-3 transition-move group-data-open/row:rotate-90"
        />
        <span class="flex text-text-3 group-data-[tone=danger]/row:text-danger">
          {props.icon}
        </span>
        <span class="font-medium whitespace-nowrap text-text">
          {props.label}
        </span>
        <span
          class={cn(
            "truncate text-text-3",
            props.mono && "font-mono text-xs",
            props.open && "invisible",
          )}
        >
          {props.preview}
        </span>
        <span class="text-xs whitespace-nowrap text-text-3 tabular-nums group-data-[tone=danger]/row:text-danger">
          {props.meta}
        </span>
      </button>
      {props.open ? (
        <div
          id={detail}
          class="flex min-w-0 flex-col gap-2.5 pt-1 pr-3.5 pb-3.5 pl-3.5 wide:pl-9"
        >
          {props.children}
        </div>
      ) : null}
    </div>
  );
}

/** A part of an open row under its label: a call's input, its result. */
function TranscriptPart(props: ComponentProps<"div"> & { label: JSX.Element }) {
  const rest = omit(props, "label", "class", "children");
  return (
    <div
      data-slot="transcript-part"
      class={cn("flex min-w-0 flex-col gap-1.5", props.class)}
      {...rest}
    >
      <span class="text-xs text-text-3">{props.label}</span>
      {props.children}
    </div>
  );
}

/** A line about the text above it: how much was cut, or that a provider withheld it. */
function TranscriptNote(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="transcript-note"
      class={cn(
        "m-0 text-sm text-text-3 [&_a]:text-text-2 [&_a]:underline [&_a]:decoration-text-3 [&_a]:underline-offset-3 [&_a:hover]:text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

/** What follows the entries: those still to render, those the switches hide, and what was cut. */
function TranscriptFoot(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="transcript-foot"
      class={cn(
        "flex flex-col items-center gap-2 py-3 text-center text-sm text-text-3 tabular-nums",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Entries held while a transcript loads, shaped like a prompt, an answer and a few tool calls. */
function TranscriptSkeleton(props: { class?: string }) {
  return (
    <div
      data-slot="transcript-skeleton"
      aria-hidden="true"
      class={cn("flex flex-col gap-3 py-2", props.class)}
    >
      <Skeleton class="h-16 w-full rounded-panel" />
      <Skeleton class="w-11/12" />
      <Skeleton class="w-3/4" />
      <Skeleton class="w-2/3" />
      <Skeleton class="w-1/2" />
    </div>
  );
}

export {
  Transcript,
  TranscriptFoot,
  TranscriptMessage,
  TranscriptNote,
  TranscriptPart,
  TranscriptRow,
  TranscriptSkeleton,
};
