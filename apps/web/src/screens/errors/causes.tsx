import {
  ErrorCauseDetail,
  ErrorCauseFact,
  ErrorCauseFacts,
  ErrorCauseLatest,
  ErrorCauseTitle,
  ErrorCauseValue,
} from "@cota/ui/components/error-cause";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSecondary,
} from "@cota/ui/components/table";
import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import { headlineOf } from "#shared/domain/headline.ts";
import { ago } from "#shared/domain/quantities.ts";
import { useNameOf } from "#shared/names.tsx";
import { counted, millis, when } from "#shared/words.ts";
import { Written } from "#shared/written.tsx";
import type { Cause } from "./queries.ts";
import type { Filtered } from "./search.ts";

/** What a cause without a message is headed by: a hang-up has none to record. */
const silent: Record<Cause["outcome"], string> = {
  ok: "No message was recorded",
  error: "No message was recorded",
  refused: "No message was recorded",
  cancelled: "The client hung up before the answer ended",
};

/** A dimension's name for people, as its filter button says it. */
export const dimensionName: Record<Filtered, string> = {
  pool: "Pool",
  provider: "Provider",
  model: "Model",
  client: "Client",
};

export function CausesHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Cause</TableHead>
        <TableHead scope="col" from="lg">
          Where
        </TableHead>
        <TableHead scope="col" numeric>
          Requests
        </TableHead>
        <TableHead scope="col" numeric from="md">
          First seen
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Last seen
        </TableHead>
        <TableHead scope="col" from="sm">
          <span class="sr-only">Latest request</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

export function CauseItem(props: {
  readonly cause: Cause;
  readonly now: number;
  readonly markOf: (pool: string) => JSX.Element;
  readonly onFilter: (dimension: Filtered, value: string) => void;
}) {
  const [open, setOpen] = createSignal(false);
  const detail = createUniqueId();
  const nameOf = useNameOf();
  const headline = createMemo(() => headlineOf(props.cause.message));
  const opens = () => props.cause.message.trim() !== headline();
  const title = () =>
    headline() === "" ? silent[props.cause.outcome] : headline();
  const first = () => millis(props.cause.firstAt);
  const last = () => millis(props.cause.lastAt);
  const Value = (value: {
    readonly dimension: Filtered;
    readonly raw: string;
    readonly children: JSX.Element;
  }) => (
    <ErrorCauseValue
      action={`Filter by ${dimensionName[value.dimension].toLowerCase()}`}
      title={value.raw}
      onClick={() => props.onFilter(value.dimension, value.raw)}
      mark={value.dimension === "pool" ? props.markOf(value.raw) : undefined}
    >
      {value.children}
    </ErrorCauseValue>
  );
  const pools = () => (
    <For each={props.cause.pools}>
      {(pool) => (
        <Value dimension="pool" raw={pool}>
          {nameOf("pool", pool)}
        </Value>
      )}
    </For>
  );
  const clients = () => (
    <For each={props.cause.clients}>
      {(client) => (
        <Value dimension="client" raw={client}>
          {nameOf("client", client)}
        </Value>
      )}
    </For>
  );
  return (
    <TableRow>
      <TableCell class="w-full max-w-0 align-top">
        <Show
          when={opens()}
          fallback={<ErrorCauseTitle>{title()}</ErrorCauseTitle>}
        >
          <ErrorCauseTitle
            open={open()}
            aria-controls={detail}
            onClick={() => setOpen(!open())}
          >
            {title()}
          </ErrorCauseTitle>
        </Show>
        <ErrorCauseFacts>
          <Show
            when={props.cause.provider !== ""}
            fallback={<ErrorCauseFact>no provider</ErrorCauseFact>}
          >
            <Value dimension="provider" raw={props.cause.provider}>
              {props.cause.provider}
            </Value>
          </Show>
          <Show when={props.cause.model !== ""}>
            <Value dimension="model" raw={props.cause.model}>
              {nameOf("model", props.cause.model)}
            </Value>
          </Show>
          <ErrorCauseFact>
            {props.cause.upstreamStatus === 0
              ? "no status"
              : `status ${props.cause.upstreamStatus}`}
          </ErrorCauseFact>
          <Show when={props.cause.errorType !== ""}>
            <ErrorCauseFact>{props.cause.errorType}</ErrorCauseFact>
          </Show>
        </ErrorCauseFacts>
        <ErrorCauseFacts class="@4xl/panel:hidden">
          {pools()}
          {clients()}
        </ErrorCauseFacts>
        <Show when={opens()}>
          <ErrorCauseDetail id={detail} hidden={!open()}>
            <Show when={open()}>
              <Written text={props.cause.message} />
            </Show>
          </ErrorCauseDetail>
        </Show>
      </TableCell>
      <TableCell from="lg" class="max-w-56 align-top">
        <span class="flex flex-wrap gap-x-3">{pools()}</span>
        <TableSecondary>
          <span class="flex flex-wrap gap-x-3">{clients()}</span>
        </TableSecondary>
      </TableCell>
      <TableCell numeric class="align-top">
        {counted(props.cause.requests)}
      </TableCell>
      <TableCell numeric from="md" class="align-top">
        <span title={when(first(), props.now)}>{ago(props.now - first())}</span>
      </TableCell>
      <TableCell numeric from="md" class="align-top">
        <span title={when(last(), props.now)}>{ago(props.now - last())}</span>
      </TableCell>
      <TableCell from="sm" class="align-top">
        <ErrorCauseLatest
          render={(rendered) => (
            <Link
              {...rendered}
              to="/requests/$id"
              params={{ id: props.cause.latestRequest }}
            />
          )}
        />
      </TableCell>
    </TableRow>
  );
}

/** A row held while the causes load, shaped like one. */
export function CauseSkeleton() {
  return (
    <TableRow aria-hidden="true">
      <TableCell class="w-full max-w-0">
        <Skeleton class="h-3.5 w-3/5" />
        <Skeleton class="mt-2 w-2/5" />
      </TableCell>
      <TableCell from="lg">
        <Skeleton class="w-24" />
        <Skeleton class="mt-2 w-16" />
      </TableCell>
      <TableCell numeric>
        <Skeleton class="ml-auto w-8" />
      </TableCell>
      <TableCell numeric from="md">
        <Skeleton class="ml-auto w-14" />
      </TableCell>
      <TableCell numeric from="md">
        <Skeleton class="ml-auto w-14" />
      </TableCell>
      <TableCell from="sm">
        <Skeleton class="w-7" />
      </TableCell>
    </TableRow>
  );
}
