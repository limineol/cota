import { Button } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FieldNote } from "@cota/ui/components/field-note";
import {
  type HueChoice,
  HuePicker,
  HueSwatch,
} from "@cota/ui/components/hue-picker";
import { Input } from "@cota/ui/components/input";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFoot,
  ListPanelHead,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { SearchField } from "@cota/ui/components/search-field";
import { Segmented } from "@cota/ui/components/segmented";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLabel,
  TableRow,
} from "@cota/ui/components/table";
import type { JSX } from "@solidjs/web";
import {
  createMemo,
  createSignal,
  For,
  Match,
  Repeat,
  Show,
  Switch,
} from "solid-js";
import { useApiMutation } from "#shared/api.ts";
import {
  formatPoolHue,
  type Hue,
  hueNames,
  poolHues,
  swatches,
} from "#shared/domain/hues.ts";
import { type NameRow, nameRows } from "#shared/domain/names.ts";
import { type Kind, readNamesAgain, useDisplayNames } from "#shared/names.tsx";
import { Problem, problemOf } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { counted, plural } from "#shared/words.ts";
import { type Pool, readPoolsAgain, usePools, useSeen } from "./queries.ts";

const kindOptions: ReadonlyArray<{
  readonly value: Kind;
  readonly label: string;
}> = [
  { value: "pool", label: "Pools" },
  { value: "model", label: "Models" },
  { value: "client", label: "Clients" },
  { value: "machine", label: "Machines" },
  { value: "project", label: "Projects" },
];

const noun: Record<Kind, string> = {
  pool: "pool",
  model: "model",
  client: "client",
  machine: "machine",
  project: "project",
};

/** How many values of a dimension `GET /api/facets` lists at most. */
const facetLimit = 100;

/** A display name's longest, in characters, as the hub counts them. */
const longestName = 80;

const source: Record<NonNullable<NameRow["source"]> | "none", string> = {
  owner: "Yours",
  "built-in": "The hub's own",
  none: "None",
};

const skeletonRows = 6;

const hueChoices: ReadonlyArray<HueChoice> = swatches.map((value) => ({
  value,
  label: hueNames[value],
}));

/** Display names: one kind's ids, each with its name in a field the owner sets and resets in place. */
export function Names(props: {
  readonly owner: boolean;
  readonly kind: Kind;
  readonly filter: string;
  readonly onKindChange: (kind: Kind) => void;
  readonly onFilterChange: (filter: string) => void;
}) {
  const names = useDisplayNames();
  const seen = useSeen();
  const pools = usePools();

  const hues = createMemo(() => poolHues(pools.data?.pools ?? []));
  const configured = createMemo(
    () => new Map((pools.data?.pools ?? []).map((pool) => [pool.id, pool])),
  );
  const glyphs = createMemo(
    () =>
      new Map(
        (pools.data?.pools ?? []).map((pool) => [
          pool.id,
          glyphOf(pool.provider),
        ]),
      ),
  );

  const read = () => {
    const now = seen();
    return now.state === "read" ? now.facets : undefined;
  };
  const rows = createMemo(() => {
    const facets = read();
    if (names.data === undefined || facets === undefined) return undefined;
    const ids = facets === null ? [] : facets[props.kind];
    return nameRows(
      ids,
      names.data.names.filter((name) => name.kind === props.kind),
      props.kind === "pool" ? [...configured().keys()] : [],
      ids.length < facetLimit,
    );
  });
  const cut = () => {
    const facets = read();
    return facets != null && facets[props.kind].length >= facetLimit;
  };

  const shown = createMemo(() => {
    const all = rows();
    if (all === undefined) return undefined;
    const needle = props.filter.trim().toLowerCase();
    const kept =
      needle === ""
        ? all
        : all.filter(
            (row) =>
              row.key.toLowerCase().includes(needle) ||
              (row.name ?? "").toLowerCase().includes(needle),
          );
    return kept.map((row) => ({ kind: props.kind, row }));
  });

  const failure = () => {
    const title = "The hub could not read the display names.";
    if (names.isError) return { title, error: names.error };
    const now = seen();
    if (now.state === "failed") return { title, error: now.error };
    return props.kind === "pool" && pools.isError && pools.data === undefined
      ? { title: "The hub could not list its pools.", error: pools.error }
      : null;
  };

  const yours = () =>
    rows()?.filter((row) => row.source === "owner").length ?? 0;

  return (
    <ListPanel aria-label="Display names">
      <ListPanelHead>
        <Segmented
          label="What to name"
          size="sm"
          value={props.kind}
          options={kindOptions}
          onValueChange={(kind) => props.onKindChange(kind)}
        />
        <SearchField
          aria-label={`Filter ${noun[props.kind]}s by id or name`}
          placeholder={`Filter ${noun[props.kind]}s by id or name`}
          value={props.filter}
          onInput={(event) => props.onFilterChange(event.currentTarget.value)}
          onSubmit={() => {}}
          class="w-full wide:w-72"
        />
        <Show when={!props.owner}>
          <Note class="basis-full">
            A reader key reads display names but cannot change them: sign in as
            the owner to name an id.
          </Note>
        </Show>
      </ListPanelHead>
      <ListPanelBody>
        <Switch>
          <Match when={failure()}>
            {(failed) => (
              <Problem
                inside
                title={failed().title}
                error={failed().error}
                onRetry={() => {
                  if (names.isError) names.refetch();
                  const now = seen();
                  if (now.state === "failed") now.retry();
                  if (pools.isError) pools.refetch();
                }}
              />
            )}
          </Match>
          <Match
            when={
              shown() === undefined ||
              (shown()?.length === 0 &&
                props.kind === "pool" &&
                pools.data === undefined)
            }
          >
            <Table aria-label="Display names loading">
              <NamesHead pools={props.kind === "pool"} />
              <TableBody>
                <Repeat count={skeletonRows}>
                  {() => <NameSkeleton pools={props.kind === "pool"} />}
                </Repeat>
              </TableBody>
            </Table>
          </Match>
          <Match when={rows()?.length === 0}>
            <Empty>
              <EmptyTitle>No {noun[props.kind]} has been seen yet.</EmptyTitle>
              <EmptyDescription>
                A {noun[props.kind]} is listed here once a request through the
                hub has one, and can be named from then on.
              </EmptyDescription>
            </Empty>
          </Match>
          <Match when={shown()?.length === 0}>
            <Empty>
              <EmptyTitle>
                No {noun[props.kind]}'s id or name holds “{props.filter.trim()}
                ”.
              </EmptyTitle>
            </Empty>
          </Match>
          <Match when={shown()}>
            {(list) => (
              <Table aria-label="Display names">
                <NamesHead pools={props.kind === "pool"} />
                <TableBody>
                  <For
                    each={list()}
                    keyed={(entry) => `${entry.kind}\u0000${entry.row.key}`}
                  >
                    {(entry) => (
                      <NameItem
                        kind={entry().kind}
                        row={entry().row}
                        owner={props.owner}
                        pool={
                          entry().kind === "pool"
                            ? configured().get(entry().row.key)
                            : undefined
                        }
                        poolsLoading={pools.data === undefined}
                        hue={hues().get(entry().row.key) ?? "neutral"}
                        glyph={
                          entry().kind === "pool"
                            ? glyphs().get(entry().row.key)
                            : undefined
                        }
                      />
                    )}
                  </For>
                </TableBody>
              </Table>
            )}
          </Match>
        </Switch>
      </ListPanelBody>
      <Show when={failure() === null && (rows()?.length ?? 0) > 0}>
        <ListPanelFoot>
          <span>
            {plural(rows()?.length ?? 0, noun[props.kind])}
            {yours() > 0 ? `, ${counted(yours())} named by you` : ""}
          </span>
          <Note>
            {cut()
              ? `The ${counted(facetLimit)} ${noun[props.kind]}s with the most requests are listed, and every ${noun[props.kind]} with a name. `
              : ""}
            A name shows everywhere but the SQL console; the id stays in the URL
            and on hover.
          </Note>
        </ListPanelFoot>
      </Show>
    </ListPanel>
  );
}

function NamesHead(props: { readonly pools: boolean }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Id</TableHead>
        <TableHead scope="col">Display name</TableHead>
        <Show when={props.pools}>
          <TableHead scope="col">Colour</TableHead>
        </Show>
        <TableHead scope="col" from="md">
          From
        </TableHead>
        <TableHead scope="col" numeric from="sm">
          Requests
        </TableHead>
        <TableHead scope="col">
          <span class="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

type Said = { readonly tone: "quiet" | "danger"; readonly text: string } | null;

/** One id: its name in a field, set on Enter or Save, put back on Escape, and removed by Reset; configured pools also carry their hue picker. */
function NameItem(props: {
  readonly kind: Kind;
  readonly row: NameRow;
  readonly owner: boolean;
  readonly pool: Pool | undefined;
  readonly poolsLoading: boolean;
  readonly hue: Hue;
  readonly glyph: JSX.Element;
}) {
  const [draft, setDraft] = createSignal<string | null>(null);
  const [note, setNote] = createSignal<Said>(null);
  const [hueNote, setHueNote] = createSignal<Said>(null);
  const set = useApiMutation(
    (name: string) => (client) =>
      client["display-names"].set({
        params: { kind: props.kind, key: props.row.key },
        payload: { name },
      }),
    async (_, queries) => readNamesAgain(queries),
  );
  const remove = useApiMutation(
    (_: undefined) => (client) =>
      client["display-names"].remove({
        params: { kind: props.kind, key: props.row.key },
      }),
    async (_, queries) => readNamesAgain(queries),
  );
  const setHue = useApiMutation(
    (hue: Hue) => (client) =>
      client.pools.setHue({
        params: { pool: props.row.key },
        payload: { hue: formatPoolHue(hue) },
      }),
    async (_, queries) => readPoolsAgain(queries),
  );
  const removeHue = useApiMutation(
    (_: undefined) => (client) =>
      client.pools.removeHue({
        params: { pool: props.row.key },
      }),
    async (_, queries) => readPoolsAgain(queries),
  );

  const current = () => props.row.name ?? "";
  const value = () => draft() ?? current();
  const edited = () => {
    const typed = draft();
    return typed !== null && typed !== current();
  };
  const pending = () => set.isPending || remove.isPending;
  const huePending = () => setHue.isPending || removeHue.isPending;

  const pickHue = (hue: Hue) => {
    if (huePending()) return;
    setHueNote(null);
    setHue.mutate(hue, {
      onSuccess: () => setHueNote({ tone: "quiet", text: "Saved." }),
      onError: (error) =>
        setHueNote({ tone: "danger", text: `Not saved: ${problemOf(error)}` }),
    });
  };
  const resetHue = () => {
    if (huePending()) return;
    setHueNote(null);
    removeHue.mutate(undefined, {
      onSuccess: () => setHueNote({ tone: "quiet", text: "Automatic." }),
      onError: (error) =>
        setHueNote({ tone: "danger", text: `Not reset: ${problemOf(error)}` }),
    });
  };
  const hueSaid = (): Said =>
    huePending()
      ? {
          tone: "quiet",
          text: setHue.isPending ? "Saving…" : "Resetting…",
        }
      : hueNote();

  const save = () => {
    if (!edited() || pending()) return;
    const name = value().trim();
    const length = [...name].length;
    if (length === 0) {
      setNote({
        tone: "danger",
        text:
          props.row.source === "owner"
            ? "A display name needs at least one character; Reset removes yours."
            : "A display name needs at least one character.",
      });
      return;
    }
    if (length > longestName) {
      setNote({
        tone: "danger",
        text: `A display name is at most ${longestName} characters; this one is ${counted(length)}.`,
      });
      return;
    }
    setNote(null);
    const key = props.row.key;
    set.mutate(name, {
      onSuccess: (answer) => {
        setDraft(null);
        setNote(
          answer.source === "built-in"
            ? {
                tone: "quiet",
                text:
                  answer.name === key
                    ? "That is its id, so your name is removed."
                    : "That is its id, so your name is removed and the hub's own shows.",
              }
            : { tone: "quiet", text: "Saved." },
        );
      },
      onError: (error) =>
        setNote({ tone: "danger", text: `Not saved: ${problemOf(error)}` }),
    });
  };
  const reset = () => {
    setNote(null);
    remove.mutate(undefined, {
      onSuccess: () => {
        setDraft(null);
        setNote({ tone: "quiet", text: "Your name is removed." });
      },
      onError: (error) =>
        setNote({ tone: "danger", text: `Not reset: ${problemOf(error)}` }),
    });
  };

  const said = (): Said =>
    pending()
      ? {
          tone: "quiet",
          text: set.isPending ? "Saving…" : "Resetting…",
        }
      : note();
  const from = () => source[props.row.source ?? "none"];
  const requests = () =>
    props.row.requests === null
      ? "not counted"
      : plural(props.row.requests, "request");

  return (
    <TableRow>
      <TableCell class="w-2/5 max-w-0">
        <span class="flex min-w-0 items-center gap-1.75">
          <Show when={props.kind === "pool"}>
            <Show
              when={!props.poolsLoading}
              fallback={<Skeleton class="size-3.5 shrink-0" />}
            >
              <PoolMark
                hue={props.hue}
                name={props.row.name ?? props.row.key}
                glyph={props.glyph}
              />
            </Show>
          </Show>
          <TableLabel title={props.row.key}>
            <code>{props.row.key}</code>
          </TableLabel>
        </span>
        <Note class="mt-0.5 @2xl/panel:hidden">
          {from()} · {requests()}
        </Note>
      </TableCell>
      <TableCell class="w-2/5 min-w-32 @2xl/panel:min-w-40">
        <Show
          when={props.owner}
          fallback={
            props.row.name === null ? (
              <Note>Its id shows.</Note>
            ) : (
              <TableLabel>{props.row.name}</TableLabel>
            )
          }
        >
          <Input
            aria-label={`Display name of ${props.row.key}`}
            value={value()}
            placeholder={props.row.key}
            aria-invalid={said()?.tone === "danger" ? "true" : undefined}
            spellcheck={false}
            autocomplete="off"
            onInput={(event) => {
              setDraft(event.currentTarget.value);
              setNote(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") save();
              if (event.key === "Escape") {
                setDraft(null);
                setNote(null);
              }
            }}
          />
        </Show>
        <Show when={said()}>
          {(now) => <FieldNote tone={now().tone}>{now().text}</FieldNote>}
        </Show>
      </TableCell>
      <Show when={props.kind === "pool"}>
        <TableCell class="whitespace-nowrap">
          <Show
            when={props.pool}
            fallback={
              props.poolsLoading ? (
                <Skeleton class="h-8 w-24" />
              ) : (
                <span title="Only configured pools have a hue">—</span>
              )
            }
          >
            {(pool) => (
              <Show
                when={props.owner}
                fallback={
                  <HueSwatch hue={props.hue} label={hueNames[props.hue]} />
                }
              >
                <HuePicker
                  label={`Colour of ${props.row.key}`}
                  value={props.hue}
                  chosen={pool().hue !== null}
                  choices={hueChoices}
                  disabled={huePending()}
                  onValueChange={pickHue}
                  onReset={resetHue}
                />
                <Show when={hueSaid()}>
                  {(now) => (
                    <FieldNote tone={now().tone}>{now().text}</FieldNote>
                  )}
                </Show>
              </Show>
            )}
          </Show>
        </TableCell>
      </Show>
      <TableCell from="md" class="whitespace-nowrap">
        {from()}
      </TableCell>
      <TableCell numeric from="sm">
        {props.row.requests === null ? (
          <span title="Not among the ids with the most requests">—</span>
        ) : (
          counted(props.row.requests)
        )}
      </TableCell>
      <TableCell class="w-20">
        <Switch>
          <Match when={props.owner && edited()}>
            <Button size="sm" disabled={pending()} onClick={save}>
              Save
            </Button>
          </Match>
          <Match when={props.owner && props.row.source === "owner"}>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending()}
              onClick={reset}
              aria-label={`Reset the name of ${props.row.key}`}
            >
              Reset
            </Button>
          </Match>
        </Switch>
      </TableCell>
    </TableRow>
  );
}

/** A row held while the names load, shaped like one. */
function NameSkeleton(props: { readonly pools: boolean }) {
  return (
    <TableRow aria-hidden="true">
      <TableCell class="w-2/5 max-w-0">
        <Skeleton class="w-32" />
      </TableCell>
      <TableCell class="w-2/5">
        <Skeleton class="h-8 w-full" />
      </TableCell>
      <Show when={props.pools}>
        <TableCell>
          <Skeleton class="h-8 w-24" />
        </TableCell>
      </Show>
      <TableCell from="md">
        <Skeleton class="w-16" />
      </TableCell>
      <TableCell numeric from="sm">
        <Skeleton class="ml-auto w-10" />
      </TableCell>
      <TableCell class="w-20" />
    </TableRow>
  );
}
