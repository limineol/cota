import {
  SessionSnippet,
  SessionTitle,
  SnippetMark,
} from "@cota/ui/components/session-table";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  TableBody,
  TableCell,
  TableFlag,
  TableHead,
  TableHeader,
  TableLabel,
  TableMagnitude,
  TableRow,
  TableSecondary,
  TableSort,
} from "@cota/ui/components/table";
import type { Render } from "@cota/ui/lib/render";
import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { For, Show } from "solid-js";
import { ago, span, tokens } from "#shared/domain/quantities.ts";
import { marks, type Tolerance } from "#shared/domain/snippet.ts";
import { Name, useNameOf } from "#shared/names.tsx";
import { onlyReported, ReportedMark } from "#shared/reported.tsx";
import type { Sort } from "#shared/sessions-search.ts";
import {
  costText,
  counted,
  dollarsOf,
  millis,
  plural,
  tokensIn,
  when,
} from "#shared/words.ts";
import type { SessionRow as Row } from "./queries.ts";

/** The table's columns, which a snippet's row spans. */
const columnCount = 8;

const withoutSession = "request:";

function Heading(props: { readonly row: Row }) {
  return (
    <Show
      when={props.row.title}
      fallback={
        <Show
          when={props.row.firstPrompt}
          fallback={
            <SessionTitle kind="none">
              {props.row.id.startsWith(withoutSession)
                ? "A request without a session"
                : "Untitled session"}
            </SessionTitle>
          }
        >
          {(prompt) => (
            <SessionTitle kind="prompt" title={prompt()}>
              {prompt()}
            </SessionTitle>
          )}
        </Show>
      }
    >
      {(title) => (
        <SessionTitle title={title().text}>{title().text}</SessionTitle>
      )}
    </Show>
  );
}

function Snippet(props: {
  readonly snippet: NonNullable<Row["snippet"]>;
  readonly q: string;
  readonly tolerance: Tolerance;
}) {
  return (
    <SessionSnippet columns={columnCount}>
      {props.snippet.start > 0 ? "…" : null}
      <For each={marks(props.snippet.text, props.q, props.tolerance)}>
        {(piece) =>
          piece.marked ? <SnippetMark>{piece.text}</SnippetMark> : piece.text
        }
      </For>
    </SessionSnippet>
  );
}

/** The first of a kind, and how many more after it: `acme/shop +2`. */
function FirstOf(props: {
  readonly kind: "pool" | "project" | "model" | "client";
  readonly values: ReadonlyArray<string>;
}) {
  const nameOf = useNameOf();
  return (
    <Show when={props.values[0]}>
      {(first) => (
        <>
          <Name kind={props.kind} value={first()} />
          {props.values.length > 1 ? (
            <span
              title={props.values
                .slice(1)
                .map((value) => nameOf(props.kind, value))
                .join(", ")}
            >
              {" "}
              +{props.values.length - 1}
            </span>
          ) : null}
        </>
      )}
    </Show>
  );
}

/** Tokens over the requests that reported usage, written as a lower bound while any did not. */
const tokensText = (row: Row) => {
  if (row.usageUnreported === row.requests) return "unreported";
  const total = tokens(tokensIn(row.usage));
  return row.usageUnreported > 0 ? `≥${total}` : total;
};

type Shown = "md" | "lg" | "xl";

const sortable: ReadonlyArray<{
  readonly sort: Sort;
  readonly label: string;
  readonly from: Shown;
}> = [
  { sort: "recent", label: "Ended", from: "md" },
  { sort: "requests", label: "Requests", from: "lg" },
  { sort: "tokens", label: "Tokens", from: "md" },
  { sort: "cost", label: "Cost", from: "md" },
];

/** The table's head; the four figures the hub sorts by are links that sort by them. */
export function SessionsHead(props: {
  readonly sort: Sort;
  readonly sortLink: (sort: Sort) => Render<HTMLButtonElement>;
}) {
  return (
    <TableHeader from="md">
      <TableRow>
        <TableHead scope="col">Session</TableHead>
        <TableHead scope="col" from="lg">
          Pool
        </TableHead>
        <TableHead scope="col" from="xl">
          Model
        </TableHead>
        <For each={sortable}>
          {(column) => {
            const sorted = () =>
              column.sort === props.sort ? "descending" : undefined;
            return (
              <TableHead
                scope="col"
                numeric
                from={column.from}
                sorted={sorted()}
              >
                <TableSort
                  numeric
                  sorted={sorted()}
                  render={props.sortLink(column.sort)}
                >
                  {column.label}
                </TableSort>
              </TableHead>
            );
          }}
        </For>
        <TableHead scope="col" numeric from="xl">
          Lasted
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

export function SessionItem(props: {
  readonly row: Row;
  readonly now: number;
  readonly q: string | null;
  readonly tolerance: Tolerance;
  readonly peak: number;
  readonly markOf: (pool: string) => JSX.Element;
}) {
  const started = () => millis(props.row.startedAt);
  const ended = () => millis(props.row.endedAt);
  const cost = () =>
    costText(dollarsOf(props.row.costUsd), props.row.unpricedRequests);
  return (
    <TableBody linked>
      <TableRow>
        <TableCell class="w-full max-w-0">
          <span class="flex min-w-0 items-center gap-1.75">
            <TableLabel
              render={(rendered) => (
                <Link
                  {...rendered}
                  to="/sessions/$session"
                  params={{ session: props.row.id }}
                />
              )}
            >
              <Heading row={props.row} />
            </TableLabel>
            {props.row.errors > 0 ? (
              <TableFlag>{plural(props.row.errors, "error")}</TableFlag>
            ) : null}
            {onlyReported(props.row.origins) ? <ReportedMark /> : null}
          </span>
          {props.row.title !== null && props.row.firstPrompt !== null ? (
            <TableSecondary class="hidden @2xl/panel:block">
              {props.row.firstPrompt}
            </TableSecondary>
          ) : null}
          <TableSecondary class="@2xl/panel:hidden">
            <span title={when(ended(), props.now)}>
              {ago(props.now - ended())}
            </span>{" "}
            · {tokensText(props.row)} tokens · {cost()} ·{" "}
            {plural(props.row.requests, "request")}
          </TableSecondary>
        </TableCell>
        <TableCell from="lg" class="max-w-44">
          <span class="flex min-w-0 items-center gap-1.5">
            <Show when={props.row.pools[0]}>
              {(pool) => <>{props.markOf(pool())}</>}
            </Show>
            <TableLabel>
              <FirstOf kind="pool" values={props.row.pools} />
            </TableLabel>
          </span>
          <TableSecondary>
            <FirstOf kind="project" values={props.row.projects} />
          </TableSecondary>
        </TableCell>
        <TableCell from="xl" class="max-w-44">
          <TableLabel class="block">
            <FirstOf kind="model" values={props.row.models} />
          </TableLabel>
          <TableSecondary>
            <FirstOf kind="client" values={props.row.clients} />
          </TableSecondary>
        </TableCell>
        <TableCell numeric from="md">
          <span title={when(ended(), props.now)}>
            {ago(props.now - ended())}
          </span>
        </TableCell>
        <TableCell numeric from="lg">
          {counted(props.row.requests)}
        </TableCell>
        <TableCell numeric from="md">
          {tokensText(props.row)}
          <TableMagnitude fraction={tokensIn(props.row.usage) / props.peak} />
        </TableCell>
        <TableCell numeric from="md">
          {cost()}
        </TableCell>
        <TableCell numeric from="xl">
          <span
            title={`${when(started(), props.now)} – ${when(ended(), props.now)}`}
          >
            {span(ended() - started())}
          </span>
        </TableCell>
      </TableRow>
      <Show when={props.q}>
        {(q) => (
          <Show when={props.row.snippet}>
            {(snippet) => (
              <Snippet
                snippet={snippet()}
                q={q()}
                tolerance={props.tolerance}
              />
            )}
          </Show>
        )}
      </Show>
    </TableBody>
  );
}

const placeholders: ReadonlyArray<Shown> = ["md", "lg", "md", "md", "xl"];

/** A row held while the list loads, shaped like one. */
export function SessionSkeleton() {
  return (
    <TableBody aria-hidden="true">
      <TableRow>
        <TableCell class="w-full max-w-0">
          <Skeleton class="h-3.5 w-3/5" />
          <Skeleton class="mt-2 w-4/5" />
        </TableCell>
        <TableCell from="lg">
          <Skeleton class="w-24" />
          <Skeleton class="mt-2 w-16" />
        </TableCell>
        <TableCell from="xl">
          <Skeleton class="w-24" />
          <Skeleton class="mt-2 w-16" />
        </TableCell>
        <For each={placeholders}>
          {(from) => (
            <TableCell numeric from={from}>
              <Skeleton class="ml-auto w-10" />
            </TableCell>
          )}
        </For>
      </TableRow>
    </TableBody>
  );
}
