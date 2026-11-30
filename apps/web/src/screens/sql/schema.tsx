import { Button } from "@cota/ui/components/button";
import {
  SchemaColumn,
  SchemaHead,
  SchemaNote,
  SchemaRail,
  SchemaSkeleton,
  SchemaTable,
  SchemaTables,
} from "@cota/ui/components/schema-tree";
import { SearchField } from "@cota/ui/components/search-field";
import { Predicate } from "effect";
import { createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { tokens } from "#shared/domain/quantities.ts";
import { counted } from "#shared/words.ts";
import { type SchemaTable as Table, useSchema } from "./queries.ts";

const units = ["KiB", "MiB", "GiB", "TiB"] as const;

/** A size in bytes, in the largest binary unit under which it is at least one, with at most one decimal. */
export const sizeOf = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${Math.round(size * 10) / 10} ${units[unit]}`;
};

const figureOf = (table: Table) =>
  [
    table.rows === null ? table.engine : tokens(table.rows),
    table.bytes === null ? null : sizeOf(table.bytes),
  ]
    .filter(Predicate.isNotNull)
    .join(" · ");

const aboutOf = (table: Table) =>
  [
    table.engine,
    table.rows === null ? null : `${counted(table.rows)} rows`,
    table.bytes === null ? null : sizeOf(table.bytes),
  ]
    .filter(Predicate.isNotNull)
    .join(" · ");

/** The tables whose name or a column's has `needle`; a table found by a column's name keeps only the columns found. */
const found = (tables: ReadonlyArray<Table>, needle: string) => {
  if (needle === "") return tables.map((table) => ({ table, opened: false }));
  return tables.flatMap((table) => {
    if (table.name.toLowerCase().includes(needle)) {
      return [{ table, opened: false }];
    }
    const columns = table.columns.filter((column) =>
      column.name.toLowerCase().includes(needle),
    );
    return columns.length === 0
      ? []
      : [{ table: { ...table, columns }, opened: true }];
  });
};

/**
 * The request log's tables beside the editor: each opens to its columns, and
 * a click on a name hands it to `onInsert`. It reads and fails on its own.
 */
export function Schema(props: {
  readonly open: boolean;
  readonly onInsert: (name: string) => void;
}) {
  const schema = useSchema();
  const [filter, setFilter] = createSignal("");
  const [opened, setOpened] = createSignal<ReadonlySet<string>>(new Set());
  const shown = createMemo(() =>
    schema.data === undefined
      ? []
      : found(schema.data.tables, filter().trim().toLowerCase()),
  );
  const toggle = (name: string) => {
    const changed = new Set(opened());
    if (changed.has(name)) changed.delete(name);
    else changed.add(name);
    setOpened(changed);
  };

  return (
    <SchemaRail
      open={props.open}
      id="sql-schema"
      aria-labelledby="sql-schema-title"
    >
      <SchemaHead>
        <h2 id="sql-schema-title">Schema</h2>
        <Show when={schema.data}>
          {(data) => <span>{data().database}</span>}
        </Show>
      </SchemaHead>
      <SearchField
        aria-label="Filter tables and columns"
        placeholder="Filter tables and columns"
        value={filter()}
        onInput={(event) => setFilter(event.currentTarget.value)}
        onSubmit={() => undefined}
      />
      <Switch>
        <Match when={schema.isPending}>
          <SchemaSkeleton />
        </Match>
        <Match when={schema.isError}>
          <SchemaNote>
            {Predicate.isTagged(schema.error, "SqlUnavailableProblem")
              ? "SQL is unavailable on this hub, so its tables cannot be read."
              : "The hub could not read the tables. The editor still runs SQL."}
          </SchemaNote>
          <div class="px-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void schema.refetch()}
            >
              Try again
            </Button>
          </div>
        </Match>
        <Match when={schema.data?.tables.length === 0}>
          <SchemaNote>The database has no tables yet.</SchemaNote>
        </Match>
        <Match when={shown().length === 0}>
          <SchemaNote>
            No table or column has “{filter().trim()}” in its name.
          </SchemaNote>
        </Match>
        <Match when={true}>
          <SchemaTables aria-label="Tables">
            <For each={shown()} keyed={(each) => each.table.name}>
              {(each) => (
                <SchemaTable
                  name={each().table.name}
                  figure={figureOf(each().table)}
                  about={
                    <>
                      <p>{aboutOf(each().table)}</p>
                      <Show when={each().table.comment !== ""}>
                        <p>{each().table.comment}</p>
                      </Show>
                    </>
                  }
                  open={each().opened !== opened().has(each().table.name)}
                  onOpenChange={() => toggle(each().table.name)}
                  onInsert={() => props.onInsert(each().table.name)}
                >
                  <For
                    each={each().table.columns}
                    keyed={(column) => column.name}
                  >
                    {(column) => (
                      <SchemaColumn
                        name={column().name}
                        type={column().type}
                        comment={column().comment}
                        onInsert={() => props.onInsert(column().name)}
                      />
                    )}
                  </For>
                </SchemaTable>
              )}
            </For>
          </SchemaTables>
        </Match>
      </Switch>
    </SchemaRail>
  );
}
