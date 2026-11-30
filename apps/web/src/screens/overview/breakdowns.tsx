import { Button } from "@cota/ui/components/button";
import { Card } from "@cota/ui/components/card";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { MagnitudeBar } from "@cota/ui/components/magnitude-bar";
import { SectionDescription, Subheading } from "@cota/ui/components/page";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFlag,
  TableHead,
  TableHeader,
  TableLabel,
  TableRow,
} from "@cota/ui/components/table";
import type { Render } from "@cota/ui/lib/render";
import { createMemo, createSignal, For, Show } from "solid-js";
import { tokens } from "#shared/domain/quantities.ts";
import { useNameOf } from "#shared/names.tsx";
import {
  costText,
  counted,
  dollarsOf,
  plural,
  tokensIn,
} from "#shared/words.ts";
import type { Breakdown } from "./queries.ts";

const shownFirst = 6;

/** The range's traffic by project or by model, its first six rows and the rest on asking; a row's name leads to its sessions by `linkOf`. */
export function BreakdownTable(props: {
  readonly title: string;
  readonly kind: "project" | "model";
  readonly breakdown: Breakdown | undefined;
  readonly during: string;
  readonly linkOf: (key: string) => Render;
}) {
  const [expanded, setExpanded] = createSignal(false);
  const nameOf = useNameOf();
  const rows = () => props.breakdown?.rows ?? [];
  const shown = () => (expanded() ? rows() : rows().slice(0, shownFirst));
  const peak = createMemo(() =>
    Math.max(1, ...rows().map((row) => tokensIn(row.usage))),
  );
  const headingId = () => `breakdown-${props.kind}`;
  return (
    <Card size="compact" aria-labelledby={headingId()} role="region">
      <Subheading id={headingId()}>{props.title}</Subheading>
      {props.breakdown === undefined ? (
        <Skeleton class="h-36 w-full" />
      ) : rows().length === 0 ? (
        <Empty>
          <EmptyTitle>No {props.kind} traffic</EmptyTitle>
          <EmptyDescription>
            Nothing was logged {props.during}.
          </EmptyDescription>
        </Empty>
      ) : (
        <Table aria-labelledby={headingId()}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                {props.kind === "project" ? "Project" : "Model"}
              </TableHead>
              <TableHead scope="col" numeric>
                Requests
              </TableHead>
              <TableHead scope="col" numeric wide>
                Sessions
              </TableHead>
              <TableHead scope="col" numeric>
                Tokens
              </TableHead>
              <TableHead scope="col" numeric wide>
                Cost
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <For each={shown()}>
              {(row) => (
                <TableRow>
                  <TableCell class="w-full max-w-0">
                    <span class="flex min-w-0 items-center gap-1.75">
                      <TableLabel
                        title={row.key}
                        render={
                          row.key === "" ? undefined : props.linkOf(row.key)
                        }
                      >
                        {row.key === ""
                          ? `No ${props.kind}`
                          : nameOf(props.kind, row.key)}
                      </TableLabel>
                      <Show when={row.errors > 0}>
                        <TableFlag>{plural(row.errors, "error")}</TableFlag>
                      </Show>
                    </span>
                    <MagnitudeBar
                      fraction={tokensIn(row.usage) / peak()}
                      class="mt-1.25 max-w-55"
                    />
                  </TableCell>
                  <TableCell numeric>{counted(row.requests)}</TableCell>
                  <TableCell numeric wide>
                    {counted(row.sessions)}
                  </TableCell>
                  <TableCell numeric>{tokens(tokensIn(row.usage))}</TableCell>
                  <TableCell numeric wide>
                    {costText(dollarsOf(row.costUsd), row.unpricedRequests)}
                  </TableCell>
                </TableRow>
              )}
            </For>
          </TableBody>
        </Table>
      )}
      <Show
        when={
          rows().length > shownFirst ||
          (props.breakdown?.distinctKeys ?? 0) > rows().length
        }
      >
        <div class="flex flex-wrap items-center gap-3">
          <Show when={rows().length > shownFirst}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(!expanded())}
            >
              {expanded() ? "Show fewer" : `Show all ${counted(rows().length)}`}
            </Button>
          </Show>
          <Show
            when={
              props.breakdown !== undefined &&
              props.breakdown.distinctKeys > rows().length
            }
          >
            <SectionDescription>
              The {counted(rows().length)} with the most requests, of{" "}
              {counted(props.breakdown?.distinctKeys ?? 0)}.
            </SectionDescription>
          </Show>
        </div>
      </Show>
    </Card>
  );
}
