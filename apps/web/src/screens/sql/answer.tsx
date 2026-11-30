import { CopyButton } from "@cota/ui/components/copy-button";
import {
  DataGrid,
  DataGridActions,
  type DataGridCell,
  DataGridFoot,
  DataGridInspector,
  DataGridMessage,
  DataGridPanel,
  DataGridText,
  dataGridOverscan,
  dataGridRowHeight,
} from "@cota/ui/components/data-grid";
import { JsonView } from "@cota/ui/components/json-view";
import { Note } from "@cota/ui/components/note";
import { createMemo, createSignal, Show } from "solid-js";
import { drawnRows } from "#shared/domain/grid.ts";
import { textOf, tsvOf } from "#shared/domain/tsv.ts";
import { counted, plural } from "#shared/words.ts";
import { cellOf, columnsOf, jsonIn } from "./cells.ts";
import type { RunAnswer } from "./queries.ts";

/** How long ClickHouse took: milliseconds under a second, then seconds to two places. */
export const elapsedOf = (milliseconds: number) =>
  milliseconds < 1000
    ? `${counted(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(2)} s`;

function Inspected(props: {
  readonly answer: RunAnswer;
  readonly cell: DataGridCell;
  readonly onClose: () => void;
}) {
  const column = () => props.answer.columns[props.cell.column];
  const value = () =>
    props.answer.rows[props.cell.row]?.[props.cell.column] ?? null;
  const json = createMemo(() => {
    const shown = value();
    return shown === null ? undefined : jsonIn(shown);
  });
  const whole = () => {
    const shown = value();
    return shown === null ? "" : textOf(shown);
  };
  return (
    <DataGridInspector
      title={
        <>
          Row {counted(props.cell.row + 1)} · <strong>{column()?.name}</strong>{" "}
          <code>{column()?.type}</code>
        </>
      }
      actions={
        value() === null ? null : (
          <CopyButton
            label="Copy the value"
            copied="The value is copied."
            value={whole}
          />
        )
      }
      onClose={() => props.onClose()}
    >
      {value() === null ? (
        <DataGridText>NULL, no value</DataGridText>
      ) : (
        <Show
          when={json()}
          fallback={
            <DataGridText>
              {whole() === "" ? "An empty string" : whole()}
            </DataGridText>
          }
        >
          {(shown) => (
            <JsonView value={shown()} class="max-h-80 overflow-auto" />
          )}
        </Show>
      )}
    </DataGridInspector>
  );
}

/**
 * An answer: its rows in a grid drawn where they are seen, a line of its
 * rows and time with a copy as TSV, what to do when the hub cut it, and the
 * cell inspected. While `stale`, a newer run is on its way.
 */
export function Answer(props: {
  readonly answer: RunAnswer;
  readonly stale: boolean;
}) {
  const [inspected, setInspected] = createSignal<DataGridCell | null>(null);
  const columns = createMemo(() => columnsOf(props.answer));
  const rows = () => props.answer.rows.length;
  return (
    <DataGridPanel stale={props.stale}>
      <Show when={props.answer.columns.length !== 0}>
        <DataGrid
          label="The answer"
          columns={columns()}
          rows={rows()}
          drawn={({ top, height }) =>
            drawnRows({
              top,
              height,
              rowHeight: dataGridRowHeight,
              rows: rows(),
              overscan: dataGridOverscan,
            })
          }
          cell={(row, column) => cellOf(props.answer.rows[row]?.[column])}
          inspected={inspected()}
          onInspect={setInspected}
        />
      </Show>
      <Show when={rows() === 0}>
        <DataGridMessage>
          <p>The query answered no rows.</p>
        </DataGridMessage>
      </Show>
      <DataGridFoot>
        <span>
          <strong>{counted(rows())}</strong> {rows() === 1 ? "row" : "rows"}
          {props.answer.truncated ? ", and more the hub did not send" : ""}
        </span>
        <span>{elapsedOf(props.answer.elapsedMs)}</span>
        <Show when={rows() !== 0}>
          <DataGridActions>
            <CopyButton
              label="Copy the answer as TSV"
              copied={`${plural(rows(), "row")} copied as TSV.`}
              value={() =>
                tsvOf(
                  props.answer.columns.map((column) => column.name),
                  props.answer.rows,
                )
              }
            >
              Copy as TSV
            </CopyButton>
          </DataGridActions>
        </Show>
        <Show when={props.answer.truncated}>
          <Note class="basis-full">
            The hub cut the answer at its limit, by default 5,000 rows or 16 MiB
            of them, set in its configuration's <code>[sql]</code>. Add a{" "}
            <code>LIMIT</code> or an aggregate, or select fewer columns, to see
            what you need within it.
          </Note>
        </Show>
      </DataGridFoot>
      <Show when={inspected()}>
        {(cell) => (
          <Inspected
            answer={props.answer}
            cell={cell()}
            onClose={() => setInspected(null)}
          />
        )}
      </Show>
    </DataGridPanel>
  );
}
