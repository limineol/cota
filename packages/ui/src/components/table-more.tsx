import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { TableCell, TableRow } from "./table.tsx";

/** One item's rows in a `table`: its row and what continues it, with no rule between them. */
function TableItem(props: ComponentProps<"tbody">) {
  const rest = omit(props, "class");
  return (
    <tbody
      data-slot="table-item"
      class={cn(
        "last:[&>tr:last-child>td]:border-b-0 [&>tr:not(:last-child)>td]:border-b-0",
        props.class,
      )}
      {...rest}
    />
  );
}

/** What continues an item's row, under it and across the table: a question asked in place, or what to do next. */
function TableMore(props: {
  columns: number;
  class?: string | undefined;
  children: JSX.Element;
}) {
  return (
    <TableRow data-slot="table-more">
      <TableCell
        colspan={props.columns}
        // oxlint-disable-next-line shadcn/require-static-classes -- the rule takes Solid's props.class for a built class; it is the caller's class, forwarded
        class={cn("pt-0 pb-3", props.class)}
      >
        {props.children}
      </TableCell>
    </TableRow>
  );
}

export { TableItem, TableMore };
