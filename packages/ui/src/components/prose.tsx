import { type ComponentProps, Dynamic, type JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** Text a person or a model wrote, in paragraphs, headings, lists and code, set at the prose size. */
function Prose(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="prose"
      class={cn(
        "flex max-w-[78ch] min-w-0 flex-col gap-2.5 text-lg break-words text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

function ProseParagraph(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="prose-paragraph"
      class={cn("m-0 whitespace-pre-wrap", props.class)}
      {...rest}
    />
  );
}

function ProseHeading(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="prose-heading"
      class={cn("m-0 mt-1 font-semibold", props.class)}
      {...rest}
    />
  );
}

function ProseList(props: {
  ordered?: boolean;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <Dynamic
      component={props.ordered ? "ol" : "ul"}
      data-slot="prose-list"
      class={cn(
        "m-0 flex flex-col gap-1 pl-5 marker:text-text-3",
        props.ordered ? "list-decimal" : "list-disc",
        props.class,
      )}
    >
      {props.children}
    </Dynamic>
  );
}

function ProseItem(props: ComponentProps<"li">) {
  const rest = omit(props, "class");
  return (
    <li
      data-slot="prose-item"
      class={cn("pl-0.5 whitespace-pre-wrap", props.class)}
      {...rest}
    />
  );
}

function ProseCode(props: ComponentProps<"code">) {
  const rest = omit(props, "class");
  return (
    <code
      data-slot="prose-code"
      class={cn(
        "rounded-block bg-surface-3 px-1 py-px font-mono text-sm",
        props.class,
      )}
      {...rest}
    />
  );
}

function ProseStrong(props: ComponentProps<"strong">) {
  const rest = omit(props, "class");
  return (
    <strong
      data-slot="prose-strong"
      class={cn("font-semibold", props.class)}
      {...rest}
    />
  );
}

/** A link written in the text, shown as its words and its address, never followed or fetched. */
function ProseLink(props: {
  url: string;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <span data-slot="prose-link" class={props.class}>
      {props.children}{" "}
      <span class="font-mono text-sm break-all text-text-3">({props.url})</span>
    </span>
  );
}

/** Code as it was written, in mono, its long lines wrapped and a long block scrolled; `quiet` for what the model was given rather than wrote. */
function CodeBlock(props: ComponentProps<"pre"> & { quiet?: boolean }) {
  const rest = omit(props, "quiet", "class");
  return (
    <pre
      data-slot="code-block"
      class={cn(
        "m-0 max-h-[32.5rem] overflow-auto rounded-panel border border-border bg-surface-2 px-3.5 py-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-text [scrollbar-width:thin]",
        props.quiet && "text-text-2",
        props.class,
      )}
      {...rest}
    />
  );
}

/** A button in the text, underlined like a link: Show all, Show less. */
function ProseButton(props: ComponentProps<"button">) {
  const rest = omit(props, "class");
  return (
    <button
      type="button"
      data-slot="prose-button"
      class={cn(
        "cursor-pointer self-start rounded-control text-sm text-text-2 underline decoration-text-3 underline-offset-3 transition-state outline-none hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
        props.class,
      )}
      {...rest}
    />
  );
}

export {
  CodeBlock,
  Prose,
  ProseButton,
  ProseCode,
  ProseHeading,
  ProseItem,
  ProseLink,
  ProseList,
  ProseParagraph,
  ProseStrong,
};
