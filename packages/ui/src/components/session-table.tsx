import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { TableCell, TableRow } from "./table.tsx";

/**
 * A session's heading in its row: its `title`, its first prompt in a quieter
 * tone when it has none (`prompt`), or what it is when it has neither
 * (`none`). It goes inside the row's `TableLabel`.
 */
function SessionTitle(
  props: ComponentProps<"span"> & {
    kind?: "title" | "prompt" | "none" | undefined;
  },
) {
  const rest = omit(props, "class", "kind");
  return (
    <span
      data-slot="session-title"
      data-kind={props.kind ?? "title"}
      class={cn(
        "font-medium text-text",
        props.kind === "prompt" && "font-normal text-text-2",
        props.kind === "none" && "font-normal text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * Where a search found the session, under its row and across the table: a
 * quiet inset of two lines at most, its words marked by `SnippetMark`.
 */
function SessionSnippet(props: {
  columns: number;
  class?: string | undefined;
  children: JSX.Element;
}) {
  return (
    <TableRow data-slot="session-snippet">
      <TableCell colspan={props.columns} class="pt-0 pb-2.5">
        <span
          class={cn(
            "block max-w-4xl rounded-control bg-surface-2 px-2.5 py-1.5 text-sm leading-relaxed break-words text-text-2 transition-state group-hover/row:bg-surface",
            props.class,
          )}
        >
          <span class="line-clamp-2">{props.children}</span>
        </span>
      </TableCell>
    </TableRow>
  );
}

function SnippetMark(props: ComponentProps<"mark">) {
  const rest = omit(props, "class");
  return (
    <mark
      data-slot="snippet-mark"
      class={cn(
        "rounded-block bg-surface-3 px-px font-medium text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

export { SessionSnippet, SessionTitle, SnippetMark };
