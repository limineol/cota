import type { ComponentProps, JSX } from "@solidjs/web";
import { createMemo, createSignal, For, omit } from "solid-js";
import { cn } from "#lib/utils.ts";

type JsonValue =
  | null
  | boolean
  | number
  | string
  | ReadonlyArray<JsonValue>
  | { readonly [key: string]: JsonValue };

/** The most characters a string shows before it is clamped. */
const clampedAt = 400;

const indent = "  ";

const count = new Intl.NumberFormat("en-US");

function Punctuation(props: { children: string }) {
  return <span class="text-text-3">{props.children}</span>;
}

function JsonString(props: { value: string }) {
  const [all, setAll] = createSignal(false);
  const characters = createMemo(() => [...props.value]);
  const shown = () =>
    !all() && characters().length > clampedAt
      ? characters().slice(0, clampedAt).join("")
      : props.value;
  return (
    <span data-slot="json-string" class="text-text-2">
      "{JSON.stringify(shown()).slice(1, -1)}
      {characters().length > clampedAt ? (
        <button
          type="button"
          onClick={() => setAll(!all())}
          class="mx-1 cursor-pointer rounded-control font-sans text-text-3 underline decoration-text-3 underline-offset-3 transition-state outline-none hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        >
          {all()
            ? "show less"
            : `… ${count.format(characters().length - clampedAt)} more characters`}
        </button>
      ) : null}
      "
    </span>
  );
}

function nodeOf(value: JsonValue, depth: number): JSX.Element {
  if (value === null) return <span class="text-text-3">null</span>;
  if (typeof value === "string") return <JsonString value={value} />;
  if (typeof value === "number" || typeof value === "boolean") {
    return <span class="font-medium text-text">{String(value)}</span>;
  }
  const inner = indent.repeat(depth + 1);
  const outer = indent.repeat(depth);
  if (Array.isArray(value)) {
    const items: ReadonlyArray<JsonValue> = value;
    if (items.length === 0) return <Punctuation>[]</Punctuation>;
    return (
      <>
        <Punctuation>[</Punctuation>
        {"\n"}
        <For each={items} keyed={false}>
          {(item, index) => (
            <span>
              {inner}
              <Node value={item()} depth={depth + 1} />
              {index < items.length - 1 ? <Punctuation>,</Punctuation> : null}
              {"\n"}
            </span>
          )}
        </For>
        {outer}
        <Punctuation>]</Punctuation>
      </>
    );
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return <Punctuation>{"{}"}</Punctuation>;
  return (
    <>
      <Punctuation>{"{"}</Punctuation>
      {"\n"}
      <For each={entries} keyed={false}>
        {(entry, index) => (
          <span>
            {inner}
            <span class="text-text">{JSON.stringify(entry()[0])}</span>
            <Punctuation>: </Punctuation>
            <Node value={entry()[1]} depth={depth + 1} />
            {index < entries.length - 1 ? <Punctuation>,</Punctuation> : null}
            {"\n"}
          </span>
        )}
      </For>
      {outer}
      <Punctuation>{"}"}</Punctuation>
    </>
  );
}

function Node(props: { value: JsonValue; depth: number }) {
  return <>{nodeOf(props.value, props.depth)}</>;
}

/**
 * A JSON value set out to be read, two spaces a level: keys in ink, strings
 * quieter, numbers and booleans in weight, null and punctuation quietest, and
 * a string longer than 400 characters clamped with a button for the rest.
 */
function JsonView(
  props: Omit<ComponentProps<"pre">, "children"> & { value: JsonValue },
) {
  const rest = omit(props, "value", "class");
  return (
    <pre
      data-slot="json-view"
      class={cn(
        "m-0 rounded-panel border border-border bg-surface-2 px-3.5 py-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap",
        props.class,
      )}
      {...rest}
    >
      <Node value={props.value} depth={0} />
    </pre>
  );
}

export { type JsonValue, JsonView };
