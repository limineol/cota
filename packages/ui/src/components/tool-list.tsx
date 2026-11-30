import type { ComponentProps, JSX } from "@solidjs/web";
import { createSignal, omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** The characters a tool's description shows before "Show all". */
const clampedAt = 240;

/** The tools a request offered the model, one under another. */
function ToolList(props: ComponentProps<"ul">) {
  const rest = omit(props, "class");
  return (
    <ul
      data-slot="tool-list"
      class={cn(
        "m-0 flex list-none flex-col divide-y divide-border p-0",
        props.class,
      )}
      {...rest}
    />
  );
}

/** One tool: its name in mono, and its description clamped, with a button for the rest. */
function ToolItem(props: { name: JSX.Element; description: string | null }) {
  const [all, setAll] = createSignal(false);
  const long = () =>
    props.description !== null && props.description.length > clampedAt;
  return (
    <li
      data-slot="tool-item"
      class="grid gap-x-6 gap-y-1 py-3 first:pt-0 @2xl:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <code class="min-w-0 font-mono text-sm font-medium break-all text-text">
        {props.name}
      </code>
      <div class="flex min-w-0 flex-col items-start gap-1 text-sm text-text-2">
        {props.description === null ? (
          <span class="text-text-3">No description</span>
        ) : (
          <p class="m-0 whitespace-pre-wrap">
            {long() && !all()
              ? `${props.description.slice(0, clampedAt).trimEnd()}…`
              : props.description}
          </p>
        )}
        {long() ? (
          <button
            type="button"
            onClick={() => setAll(!all())}
            class="cursor-pointer rounded-control text-sm text-text-3 underline decoration-text-3 underline-offset-3 transition-state outline-none hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
          >
            {all() ? "Show less" : "Show all"}
          </button>
        ) : null}
      </div>
    </li>
  );
}

export { ToolItem, ToolList };
