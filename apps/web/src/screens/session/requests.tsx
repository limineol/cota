import { Button } from "@cota/ui/components/button";
import { Empty, EmptyTitle } from "@cota/ui/components/empty";
import { X } from "@cota/ui/components/icons";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFilters,
  ListPanelFoot,
  ListPanelHead,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import { RequestEnded, RequestRole } from "@cota/ui/components/request-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLabel,
  TableMagnitude,
  TableRow,
  TableSecondary,
} from "@cota/ui/components/table";
import { Link } from "@tanstack/solid-router";
import { createMemo, For, Match, Show, Switch } from "solid-js";
import { tokens } from "#shared/domain/quantities.ts";
import { countedIn, ValuesFilter } from "#shared/filter.tsx";
import { useNameOf } from "#shared/names.tsx";
import {
  costText,
  counted,
  dollarsOf,
  durationOf,
  millis,
  plural,
} from "#shared/words.ts";
import type { RequestSummary } from "./queries.ts";
import { type Outcome, outcomes, type Role, roles } from "./search.ts";

/** How many rows the list shows at first, and adds each time the reader asks for more. */
export const shownAtOnce = 200;

/** The DOM id of a request's link, which the context columns lead to. */
export const rowIdOf = (request: string) => `request-${request}`;

export const roleWords: Record<Role, string> = {
  main: "Main",
  subagent: "Subagent",
  title: "Title",
  utility: "Utility",
};

const outcomeWords: Record<Outcome, string> = {
  ok: "Answered",
  error: "Errors",
  refused: "Refused",
  cancelled: "Cancelled",
};

const secondsOf = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The requests the filters keep, newest first. */
export const listedOf = (
  requests: ReadonlyArray<RequestSummary>,
  role: ReadonlyArray<Role>,
  outcome: ReadonlyArray<Outcome>,
) =>
  requests
    .filter(
      (each) =>
        (role.length === 0 || role.includes(each.requestRole)) &&
        (outcome.length === 0 || outcome.includes(each.outcome)),
    )
    .toReversed();

const countsOf = <T extends string>(
  values: ReadonlyArray<T>,
  of: (request: RequestSummary) => T,
  requests: ReadonlyArray<RequestSummary>,
) =>
  values.flatMap((value) => {
    const count = requests.filter((each) => of(each) === value).length;
    return count === 0 ? [] : [{ value, requests: count }];
  });

const sizeOf = (size: number | null) =>
  size === null ? "unreported" : tokens(size);

const costOf = (request: RequestSummary) =>
  request.costUsd === null
    ? "no price"
    : costText(dollarsOf(request.costUsd), 0);

function Ended(props: { readonly request: RequestSummary }) {
  const nameOf = useNameOf();
  return (
    <Switch fallback={<RequestEnded tone="unseen">answered</RequestEnded>}>
      <Match when={props.request.outcome === "error"}>
        <RequestEnded tone="danger">
          {props.request.upstreamStatus > 0
            ? `error ${props.request.upstreamStatus}`
            : "error"}
        </RequestEnded>
      </Match>
      <Match when={props.request.outcome === "refused"}>
        <RequestEnded>refused</RequestEnded>
      </Match>
      <Match when={props.request.outcome === "cancelled"}>
        <RequestEnded>cancelled</RequestEnded>
      </Match>
      <Match when={props.request.divertedFrom}>
        {(pool) => (
          <RequestEnded tone="quiet">
            diverted from {nameOf("pool", pool())}
          </RequestEnded>
        )}
      </Match>
    </Switch>
  );
}

function RequestsHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Time</TableHead>
        <TableHead scope="col">Role</TableHead>
        <TableHead scope="col" from="lg">
          Model
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Prompt
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Output
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Cost
        </TableHead>
        <TableHead scope="col" numeric from="lg">
          Lasted
        </TableHead>
        <TableHead scope="col" numeric>
          Ended
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function RequestItem(props: {
  readonly request: RequestSummary;
  readonly peak: number;
  readonly marked: boolean;
}) {
  const nameOf = useNameOf();
  return (
    <TableBody linked marked={props.marked}>
      <TableRow>
        <TableCell>
          <TableLabel
            render={(rendered) => (
              <Link
                {...rendered}
                id={rowIdOf(props.request.id)}
                to="/requests/$id"
                params={{ id: props.request.id }}
              />
            )}
          >
            {secondsOf.format(millis(props.request.startedAt))}
          </TableLabel>
          <TableSecondary class="@2xl/panel:hidden">
            {sizeOf(props.request.promptSize)} →{" "}
            {sizeOf(props.request.outputTokens)} · {costOf(props.request)}
          </TableSecondary>
        </TableCell>
        <TableCell class="align-top @2xl/panel:align-middle">
          <RequestRole main={props.request.requestRole === "main"}>
            {roleWords[props.request.requestRole]}
          </RequestRole>
        </TableCell>
        <TableCell from="lg" class="w-full max-w-0">
          <span class="block truncate" title={props.request.model}>
            {nameOf("model", props.request.model)}
          </span>
        </TableCell>
        <TableCell numeric from="md">
          {sizeOf(props.request.promptSize)}
          <TableMagnitude
            fraction={(props.request.promptSize ?? 0) / props.peak}
          />
        </TableCell>
        <TableCell numeric from="md">
          {sizeOf(props.request.outputTokens)}
        </TableCell>
        <TableCell numeric from="md">
          {costOf(props.request)}
        </TableCell>
        <TableCell numeric from="lg">
          {durationOf(props.request.durationMs)}
        </TableCell>
        <TableCell numeric class="align-top @2xl/panel:align-middle">
          <Ended request={props.request} />
        </TableCell>
      </TableRow>
    </TableBody>
  );
}

export function Requests(props: {
  readonly requests: ReadonlyArray<RequestSummary>;
  readonly requestsCut: number;
  readonly role: ReadonlyArray<Role>;
  readonly outcome: ReadonlyArray<Outcome>;
  readonly onRoleChange: (role: Role, on: boolean) => void;
  readonly onOutcomeChange: (outcome: Outcome, on: boolean) => void;
  readonly onReset: () => void;
  readonly shown: number;
  readonly onShowMore: () => void;
  readonly marked: string | null;
}) {
  const listed = createMemo(() =>
    listedOf(props.requests, props.role, props.outcome),
  );
  const peak = createMemo(() =>
    Math.max(1, ...props.requests.map((each) => each.promptSize ?? 0)),
  );
  const older = () => listed().length - props.shown;
  return (
    <ListPanel aria-label="Requests">
      <ListPanelHead>
        <ListPanelFilters
          end={
            props.role.length + props.outcome.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => props.onReset()}>
                Reset <X aria-hidden="true" />
              </Button>
            ) : null
          }
        >
          <ValuesFilter
            label="Role"
            values={countsOf(roles, (each) => each.requestRole, props.requests)}
            failed={false}
            chosen={props.role}
            nameOf={(each) => roleWords[each]}
            onToggle={props.onRoleChange}
            note={countedIn}
          />
          <ValuesFilter
            label="Outcome"
            values={countsOf(outcomes, (each) => each.outcome, props.requests)}
            failed={false}
            chosen={props.outcome}
            nameOf={(each) => outcomeWords[each]}
            onToggle={props.onOutcomeChange}
            note={countedIn}
          />
        </ListPanelFilters>
      </ListPanelHead>
      <ListPanelBody>
        <Show
          when={listed().length > 0}
          fallback={
            <Empty>
              <EmptyTitle>No listed request has these filters.</EmptyTitle>
            </Empty>
          }
        >
          <Table aria-label="Requests, newest first">
            <RequestsHead />
            <For
              each={listed().slice(0, props.shown)}
              keyed={(request) => request.id}
            >
              {(request) => (
                <RequestItem
                  request={request()}
                  peak={peak()}
                  marked={request().id === props.marked}
                />
              )}
            </For>
          </Table>
        </Show>
      </ListPanelBody>
      <ListPanelFoot>
        <div class="flex flex-col gap-1">
          <span>
            {listed().length === props.requests.length
              ? plural(props.requests.length, "request")
              : `${counted(listed().length)} of ${plural(props.requests.length, "request")}`}
          </span>
          <Show when={props.requestsCut > 0}>
            <Note>
              {counted(props.requestsCut)} older{" "}
              {props.requestsCut === 1 ? "request is" : "requests are"} left
              out: the hub lists only a session's latest{" "}
              {counted(props.requests.length)}.
            </Note>
          </Show>
        </div>
        <Show when={older() > 0}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => props.onShowMore()}
          >
            Show {counted(Math.min(shownAtOnce, older()))} older
          </Button>
        </Show>
      </ListPanelFoot>
    </ListPanel>
  );
}
