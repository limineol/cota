import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Search } from "./icons.tsx";

/**
 * A search: a form of role `search` holding one 32px field behind a
 * magnifier, and `end`, a small control such as how it matches, inside the
 * field's end. The form's `onSubmit` is the search; the field takes the
 * input's props.
 */
function SearchField(
  props: Omit<ComponentProps<"input">, "onSubmit"> & {
    onSubmit: () => void;
    end?: JSX.Element;
  },
) {
  const rest = omit(props, "onSubmit", "end", "class");
  return (
    // biome-ignore lint/a11y/useSemanticElements: aria-query, which the stories' role queries read, does not yet give the search element its role
    <form
      data-slot="search-field"
      role="search"
      class={cn(
        "relative flex h-8 min-w-0 items-center rounded-control border border-border-strong bg-surface transition-state hover:border-text-3 has-[input[type=search]:focus-visible]:outline-2 has-[input[type=search]:focus-visible]:outline-offset-2 has-[input[type=search]:focus-visible]:outline-text",
        props.class,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <Search class="pointer-events-none absolute left-2.5 size-3.5 text-text-3" />
      <input
        type="search"
        spellcheck={false}
        autocomplete="off"
        class="h-full w-full min-w-0 bg-transparent pr-2 pl-8 text-base text-text outline-none placeholder:text-text-3 [&::-webkit-search-cancel-button]:hidden"
        {...rest}
      />
      {props.end === undefined ? null : (
        <span class="flex shrink-0 pr-0.75">{props.end}</span>
      )}
    </form>
  );
}

export { SearchField };
