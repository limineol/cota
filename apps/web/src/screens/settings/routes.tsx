import { Button } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FieldNote } from "@cota/ui/components/field-note";
import { ArrowDown, ArrowUp, Plus, X } from "@cota/ui/components/icons";
import { Input } from "@cota/ui/components/input";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFoot,
  ListPanelHead,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { RouteFields, RouteFieldsHead } from "@cota/ui/components/route-fields";
import { Segmented } from "@cota/ui/components/segmented";
import { Select, type SelectOption } from "@cota/ui/components/select";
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@cota/ui/components/tooltip";
import type { JSX } from "@solidjs/web";
import { Effect } from "effect";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Repeat,
  Show,
  Switch,
} from "solid-js";
import { type Client, useApiMutation } from "#shared/api.ts";
import { poolHues } from "#shared/domain/hues.ts";
import {
  added,
  type Draft,
  moveDown,
  moveUp,
  offeredPools,
  type Placed,
  placed,
  type Refusal,
  type Refusals,
  type RoutedClient,
  removeAt,
  type Sent,
  sendingOf,
} from "#shared/domain/routes.ts";
import { useNameOf } from "#shared/names.tsx";
import { Problem, problemOf } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { useQueryClient } from "#shared/query.tsx";
import { counted, millis, plural, when } from "#shared/words.ts";
import {
  type RouteList,
  readRoutesAgain,
  usePools,
  useRoutes,
} from "./queries.ts";
import { WhichPool } from "./which-pool.tsx";

/** The most routes one client's list holds (`docs/specs/routes/spec.md`, Values). */
const mostRoutes = 200;

/** A pattern's longest, as the hub takes one; a field held to it in UTF-16 units holds no more code points. */
const longestPattern = 200;

const skeletonRows = 3;

/** A client's list while it is edited: its routes as shown, its default pool, and the revision it was read at. */
export interface Edit {
  readonly revision: number;
  readonly routes: ReadonlyArray<Draft>;
  readonly defaultPool: string | null;
}

const editOf = (list: RouteList): Edit => ({
  revision: list.revision,
  routes: list.routes.map((route, index) => ({
    key: index,
    pattern: route.pattern,
    pool: route.pool,
  })),
  defaultPool: list.defaultPool?.pool ?? null,
});

const sameAs = (edit: Edit, list: RouteList) =>
  edit.routes.length === list.routes.length &&
  edit.routes.every(
    (route, index) =>
      route.pattern === list.routes[index]?.pattern &&
      route.pool === list.routes[index]?.pool,
  ) &&
  edit.defaultPool === (list.defaultPool?.pool ?? null);

type Saved =
  | { readonly _tag: "Stored" }
  | { readonly _tag: "Refused"; readonly refusals: ReadonlyArray<Refusal> }
  | { readonly _tag: "Changed" };

const changeRoutes =
  (client: RoutedClient) =>
  (sent: Sent) =>
  (api: Client): Effect.Effect<Saved, unknown> =>
    api.routes.change({ params: { client }, payload: sent }).pipe(
      Effect.as<Saved>({ _tag: "Stored" }),
      Effect.catchTag("RoutesRefusedProblem", ({ refusals }) =>
        Effect.succeed<Saved>({ _tag: "Refused", refusals }),
      ),
      Effect.catchTag("RoutesChangedProblem", () =>
        Effect.succeed<Saved>({ _tag: "Changed" }),
      ),
    );

type Outcome =
  | { readonly _tag: "Saved" }
  | { readonly _tag: "Refused"; readonly where: Refusals }
  | { readonly _tag: "Changed" }
  | { readonly _tag: "Failed"; readonly error: unknown }
  | { readonly _tag: "Unchosen"; readonly positions: ReadonlyArray<number> };

/** Where the focus goes once the list has changed under it. */
type Focus =
  | { readonly key: number; readonly control: "pattern" | "up" | "down" }
  | { readonly key: null; readonly control: "add" };

/** Settings → Routes: one routed client's routes, edited in place and saved whole, and which pool a project would bill. */
export function Routes(props: {
  readonly owner: boolean;
  readonly client: RoutedClient;
  readonly project: string;
  readonly onClientChange: (client: RoutedClient) => void;
  readonly onAsk: (project: string) => void;
}) {
  const [edits, setEdits] = createSignal<ReadonlyMap<RoutedClient, Edit>>(
    new Map(),
  );
  const edit = () => edits().get(props.client) ?? null;
  return (
    <div class="flex flex-col gap-5">
      <Show when={props.client} keyed>
        {(client) => (
          <RoutesPanel
            owner={props.owner}
            client={client}
            edit={edit()}
            onEdit={(next) =>
              setEdits((before) => {
                const after = new Map(before);
                if (next === null) after.delete(client);
                else after.set(client, next);
                return after;
              })
            }
            onClientChange={(chosen) => props.onClientChange(chosen)}
          />
        )}
      </Show>
      <WhichPool
        client={props.client}
        project={props.project}
        edited={edit() !== null}
        onAsk={(project) => props.onAsk(project)}
      />
    </div>
  );
}

function RoutesPanel(props: {
  readonly owner: boolean;
  readonly client: RoutedClient;
  readonly edit: Edit | null;
  readonly onEdit: (edit: Edit | null) => void;
  readonly onClientChange: (client: RoutedClient) => void;
}) {
  const nameOf = useNameOf();
  const queries = useQueryClient();
  const lists = useRoutes();
  const pools = usePools();
  const [outcome, setOutcome] = createSignal<Outcome | null>(null);
  const [focus, setFocus] = createSignal<Focus | null>(null);
  const controls = new Map<string, HTMLElement>();
  const save = useApiMutation(
    (sent: Sent) => changeRoutes(props.client)(sent),
    async (saved, queries) => {
      if (saved._tag === "Stored") await readRoutesAgain(queries);
    },
  );

  createEffect(
    () => focus(),
    (asked) => {
      if (asked === null) return;
      controls.get(`${asked.control}:${asked.key ?? ""}`)?.focus();
      setFocus(null);
    },
  );

  const clientName = () => nameOf("client", props.client);
  const stored = createMemo(() =>
    lists.data?.clients.find((list) => list.client === props.client),
  );
  const all = () => pools.data?.pools;
  const hues = createMemo(() => poolHues((all() ?? []).map((pool) => pool.id)));

  const markOf = (id: string): JSX.Element => {
    const pool = all()?.find((each) => each.id === id);
    return (
      <PoolMark
        hue={hues().get(id) ?? "neutral"}
        name={nameOf("pool", id)}
        glyph={pool === undefined ? undefined : glyphOf(pool.provider)}
      />
    );
  };

  /* A getter, so that the trigger and the list each draw a mark of their own: one element can stand in one place only. */
  const optionOf = (id: string): SelectOption<string | null> => ({
    value: id,
    label: nameOf("pool", id),
    get mark() {
      return markOf(id);
    },
  });

  const optionsFor = (chosen: string | null) => {
    const offered = offeredPools(props.client, all() ?? [], chosen);
    return [
      ...offered.fitting.map((pool) => optionOf(pool.id)),
      ...(offered.unfit === null ? [] : [optionOf(offered.unfit)]),
    ];
  };

  /** Why the hub says a stored pool no longer fits, read from the pools it lists. */
  const unfitWords = (id: string, what: "route" | "default") => {
    const pool = all()?.find((each) => each.id === id);
    const stops =
      what === "route"
        ? "launches of the projects this route matches stop until it is changed."
        : "launches no route matches stop until it is changed.";
    if (pool === undefined) {
      return `The configuration no longer has the pool ${id}: ${stops}`;
    }
    return pool.kind === "observed"
      ? `${nameOf("pool", id)} is an observed pool, which speaks no protocol: ${stops}`
      : `${nameOf("pool", id)} does not speak ${clientName()}'s protocol any more: ${stops}`;
  };

  const unfit = createMemo(() => {
    const list = stored();
    return new Set([
      ...(list?.routes ?? [])
        .filter((route) => !route.fits)
        .map((route) => route.pool),
      ...(list?.defaultPool?.fits === false ? [list.defaultPool.pool] : []),
    ]);
  });

  const shown = createMemo(() => {
    const list = stored();
    return props.edit ?? (list === undefined ? null : editOf(list));
  });
  const edited = () => {
    const list = stored();
    return (
      props.edit !== null && list !== undefined && !sameAs(props.edit, list)
    );
  };

  const editTo = (next: Edit) => {
    const said = outcome();
    if (said?._tag !== "Refused" && said?._tag !== "Changed") {
      setOutcome(null);
    }
    props.onEdit(next);
  };

  /** Drops what was said of a route once it changes: the hub's word was about what it was. */
  const forget = (key: number | null) => {
    const said = outcome();
    if (said?._tag !== "Refused") return;
    const routes = new Map(said.where.routes);
    if (key !== null) routes.delete(key);
    setOutcome({
      _tag: "Refused",
      where: {
        ...said.where,
        routes,
        defaultPool: key === null ? [] : said.where.defaultPool,
      },
    });
  };

  const sendNow = () => {
    const now = shown();
    if (now === null || save.isPending) return;
    const sending = sendingOf(now.revision, now.routes, now.defaultPool);
    if (sending._tag === "Unchosen") {
      setOutcome({ _tag: "Unchosen", positions: sending.positions });
      return;
    }
    setOutcome(null);
    save.mutate(sending.body, {
      onSuccess: (saved) => {
        switch (saved._tag) {
          case "Stored":
            props.onEdit(null);
            setOutcome({ _tag: "Saved" });
            return;
          case "Refused":
            setOutcome({
              _tag: "Refused",
              where: placed(saved.refusals, sending.keys),
            });
            return;
          case "Changed":
            setOutcome({ _tag: "Changed" });
            return;
        }
      },
      onError: (error) => setOutcome({ _tag: "Failed", error }),
    });
  };

  const drop = () => {
    props.onEdit(null);
    setOutcome(null);
  };

  const readAgain = () => {
    props.onEdit(null);
    setOutcome(null);
    void readRoutesAgain(queries);
  };

  const keep =
    (key: string) =>
    (element: HTMLElement): void => {
      controls.set(key, element);
    };

  const refused = () => {
    const said = outcome();
    return said?._tag === "Refused" ? said.where : null;
  };

  const positionOf = (view: Edit, key: number) =>
    view.routes.findIndex((route) => route.key === key) + 1;

  const refusalWords = (
    view: Edit,
    said: Placed,
    what: "route" | "default",
  ) => {
    switch (said.reason) {
      case "not-a-pattern":
        return "Not a project pattern: a project, or the start of one followed by a single *, of at most 200 characters.";
      case "no-such-pool":
        return what === "route"
          ? "The configuration has no such pool."
          : "The configuration has no such pool: choose another, or None.";
      case "pool-not-for-client":
        return `This pool does not speak ${clientName()}'s protocol.`;
      case "same-pattern":
        return "An earlier route has the same pattern, so this one would never be reached.";
      case "shadowed": {
        const position =
          said.shadowedBy === null ? 0 : positionOf(view, said.shadowedBy);
        const shadowing = view.routes[position - 1];
        return position === 0 || shadowing === undefined
          ? "An earlier route matches every project this one does, so this one would never be reached."
          : `Route ${position}, ${shadowing.pattern.trim() || "with no pattern"}, matches every project this one does, so this one would never be reached.`;
      }
    }
  };

  const notesOf = (view: Edit, route: Draft) => [
    ...(refused()?.routes.get(route.key) ?? []).map((said) => ({
      text: refusalWords(view, said, "route"),
      on:
        said.reason === "no-such-pool" || said.reason === "pool-not-for-client"
          ? ("pool" as const)
          : ("pattern" as const),
    })),
    ...(outcome()?._tag === "Unchosen" && route.pool === null
      ? [{ text: "Choose a pool for this route.", on: "pool" as const }]
      : []),
    ...(route.pool !== null && unfit().has(route.pool)
      ? [{ text: unfitWords(route.pool, "route"), on: "pool" as const }]
      : []),
  ];

  const defaultNotesOf = (view: Edit) => [
    ...(refused()?.defaultPool ?? []).map((said) =>
      refusalWords(view, said, "default"),
    ),
    ...(view.defaultPool !== null && unfit().has(view.defaultPool)
      ? [unfitWords(view.defaultPool, "default")]
      : []),
  ];

  const ready = () => (all() === undefined ? null : shown());
  const columns = () => (props.owner ? 3 : 2);

  const status = (list: RouteList) => {
    if (save.isPending) return <span>Saving…</span>;
    const said = outcome();
    switch (said?._tag) {
      case "Saved":
        return <FieldNote class="mt-0">Saved.</FieldNote>;
      case "Unchosen":
        return (
          <FieldNote tone="danger" class="mt-0">
            Not saved: {said.positions.length === 1 ? "route" : "routes"}{" "}
            {said.positions.join(", ")}{" "}
            {said.positions.length === 1 ? "has" : "have"} no pool.
          </FieldNote>
        );
      case "Refused": {
        const count =
          [...said.where.routes.values()].length +
          (said.where.defaultPool.length > 0 ? 1 : 0);
        return (
          <FieldNote tone="danger" class="mt-0">
            Not saved: the hub refused{" "}
            {count === 0 ? "the routes" : plural(count, "row")}, as said on{" "}
            {count === 1 ? "it" : "each"}.
            {said.where.unplaced.length > 0
              ? ` It also refused ${said.where.unplaced
                  .map((refusal) => `route ${refusal.position}`)
                  .join(", ")}, which is no longer listed.`
              : ""}
          </FieldNote>
        );
      }
      case "Changed":
        return (
          <FieldNote tone="danger" class="mt-0">
            Not saved: the routes of {clientName()} were changed from another
            browser since they were read. Reading them again drops this edit.
          </FieldNote>
        );
      case "Failed":
        return (
          <FieldNote tone="danger" class="mt-0">
            Not saved: {problemOf(said.error)}
          </FieldNote>
        );
      case undefined:
        return edited() ? (
          <span>Edited, not saved.</span>
        ) : (
          <span>
            {plural(list.routes.length, "route")} ·{" "}
            {list.changedAt === null
              ? "Never saved"
              : `Saved ${when(millis(list.changedAt), Date.now())}`}
          </span>
        );
    }
  };

  return (
    <ListPanel aria-label="Routes">
      <ListPanelHead>
        <Segmented
          label="Which client"
          size="sm"
          value={props.client}
          options={(["claude-code", "codex"] as const).map((each) => ({
            value: each,
            label: nameOf("client", each),
          }))}
          onValueChange={(client) => props.onClientChange(client)}
        />
        <Note class="min-w-0 flex-1 basis-64 self-center">
          Routes are tried in order, and the first whose pattern matches a
          launch's project chooses its pool.
        </Note>
        <Show when={!props.owner}>
          <Note class="basis-full">
            A reader key reads the routes but cannot change them: sign in as the
            owner to change them.
          </Note>
        </Show>
      </ListPanelHead>
      <ListPanelBody>
        <Switch>
          <Match when={lists.isError || pools.isError}>
            <Problem
              inside
              title={
                lists.isError
                  ? "The hub could not read the routes."
                  : "The hub could not list its pools."
              }
              error={lists.isError ? lists.error : pools.error}
              onRetry={() => {
                if (lists.isError) lists.refetch();
                if (pools.isError) pools.refetch();
              }}
            />
          </Match>
          <Match when={ready() === null}>
            <Table aria-label={`Routes of ${clientName()} loading`}>
              <RoutesHead owner={props.owner} />
              <TableBody>
                <Repeat count={skeletonRows}>
                  {() => <RouteSkeleton owner={props.owner} />}
                </Repeat>
              </TableBody>
            </Table>
          </Match>
          <Match when={ready()}>
            {(view) => {
              const defaultPool = createMemo(() => view().defaultPool);
              const defaultOptions = createMemo(() => [
                { value: null, label: "None" },
                ...optionsFor(defaultPool()),
              ]);
              return (
                <Table aria-label={`Routes of ${clientName()}`}>
                  <RoutesHead owner={props.owner} />
                  <TableBody>
                    <For
                      each={view().routes.map((route) => route.key)}
                      fallback={
                        <TableRow>
                          <TableCell colspan={columns()}>
                            <Empty>
                              <EmptyTitle>
                                {clientName()} has no routes.
                              </EmptyTitle>
                              <EmptyDescription>
                                A route sends the launches of every project its
                                pattern matches, such as acme/*, to one pool.
                                Without one, every launch of {clientName()}{" "}
                                bills the default pool.
                              </EmptyDescription>
                            </Empty>
                          </TableCell>
                        </TableRow>
                      }
                    >
                      {(key, index) => (
                        <Show
                          when={view().routes.find(
                            (route) => route.key === key,
                          )}
                        >
                          {(route) => {
                            const position = () => index() + 1;
                            const label = () => `route ${position()}`;
                            const notes = createMemo(() =>
                              notesOf(view(), route()),
                            );
                            const pool = createMemo(() => route().pool);
                            const options = createMemo(() =>
                              optionsFor(pool()),
                            );
                            return (
                              <TableRow>
                                <TableCell numeric class="w-8 align-top">
                                  {props.owner ? (
                                    <span class="mt-1.5 block">
                                      {position()}
                                    </span>
                                  ) : (
                                    position()
                                  )}
                                </TableCell>
                                <TableCell class="w-full max-w-0">
                                  <RouteFields
                                    match={
                                      props.owner ? (
                                        <Input
                                          ref={keep(`pattern:${key}`)}
                                          aria-label={`Pattern of ${label()}`}
                                          value={route().pattern}
                                          placeholder="acme/*"
                                          maxlength={longestPattern}
                                          spellcheck={false}
                                          autocomplete="off"
                                          aria-invalid={
                                            notes().some(
                                              (note) => note.on === "pattern",
                                            )
                                              ? "true"
                                              : undefined
                                          }
                                          onInput={(event) => {
                                            const pattern =
                                              event.currentTarget.value;
                                            const now = view();
                                            forget(key);
                                            editTo({
                                              ...now,
                                              routes: now.routes.map((each) =>
                                                each.key === key
                                                  ? { ...each, pattern }
                                                  : each,
                                              ),
                                            });
                                          }}
                                        />
                                      ) : (
                                        <TableLabel title={route().pattern}>
                                          <code>{route().pattern}</code>
                                        </TableLabel>
                                      )
                                    }
                                    target={
                                      props.owner ? (
                                        <Select
                                          label={`Pool of ${label()}`}
                                          size="field"
                                          class="w-full"
                                          value={route().pool}
                                          placeholder="Choose a pool"
                                          invalid={notes().some(
                                            (note) => note.on === "pool",
                                          )}
                                          options={options()}
                                          onValueChange={(pool) => {
                                            if (pool === route().pool) return;
                                            const now = view();
                                            forget(key);
                                            editTo({
                                              ...now,
                                              routes: now.routes.map((each) =>
                                                each.key === key
                                                  ? { ...each, pool }
                                                  : each,
                                              ),
                                            });
                                          }}
                                        />
                                      ) : (
                                        <PoolName
                                          id={route().pool}
                                          mark={markOf}
                                        />
                                      )
                                    }
                                  />
                                  <For each={notes()}>
                                    {(note) => (
                                      <FieldNote tone="danger">
                                        {note.text}
                                      </FieldNote>
                                    )}
                                  </For>
                                </TableCell>
                                <Show when={props.owner}>
                                  <TableCell class="align-top">
                                    <span class="mt-0.5 flex items-center gap-0.5">
                                      <IconAction
                                        label={`Move ${label()} up`}
                                        disabled={index() === 0}
                                        ref={keep(`up:${key}`)}
                                        onClick={() => {
                                          const now = view();
                                          const at = index();
                                          editTo({
                                            ...now,
                                            routes: moveUp(now.routes, at),
                                          });
                                          setFocus({
                                            key,
                                            control: at === 1 ? "down" : "up",
                                          });
                                        }}
                                      >
                                        <ArrowUp />
                                      </IconAction>
                                      <IconAction
                                        label={`Move ${label()} down`}
                                        disabled={
                                          index() === view().routes.length - 1
                                        }
                                        ref={keep(`down:${key}`)}
                                        onClick={() => {
                                          const now = view();
                                          const at = index();
                                          editTo({
                                            ...now,
                                            routes: moveDown(now.routes, at),
                                          });
                                          setFocus({
                                            key,
                                            control:
                                              at === now.routes.length - 2
                                                ? "up"
                                                : "down",
                                          });
                                        }}
                                      >
                                        <ArrowDown />
                                      </IconAction>
                                      <IconAction
                                        label={`Remove ${label()}`}
                                        onClick={() => {
                                          const now = view();
                                          const at = index();
                                          const after = now.routes[at + 1];
                                          forget(key);
                                          editTo({
                                            ...now,
                                            routes: removeAt(now.routes, at),
                                          });
                                          setFocus(
                                            after === undefined
                                              ? { key: null, control: "add" }
                                              : {
                                                  key: after.key,
                                                  control: "pattern",
                                                },
                                          );
                                        }}
                                      >
                                        <X />
                                      </IconAction>
                                    </span>
                                  </TableCell>
                                </Show>
                              </TableRow>
                            );
                          }}
                        </Show>
                      )}
                    </For>
                  </TableBody>
                  <Show when={props.owner}>
                    <TableBody>
                      <TableRow>
                        <TableCell />
                        <TableCell colspan={columns() - 1}>
                          <Button
                            ref={keep("add:")}
                            variant="outline"
                            size="sm"
                            disabled={view().routes.length >= mostRoutes}
                            onClick={() => {
                              const now = view();
                              const key =
                                Math.max(
                                  -1,
                                  ...now.routes.map((route) => route.key),
                                ) + 1;
                              editTo({
                                ...now,
                                routes: added(now.routes, {
                                  key,
                                  pattern: "",
                                  pool: null,
                                }),
                              });
                              setFocus({ key, control: "pattern" });
                            }}
                          >
                            <Plus data-icon="inline-start" />
                            Add a route
                          </Button>
                          <Show when={view().routes.length >= mostRoutes}>
                            <Note class="mt-1">
                              A client keeps at most {counted(mostRoutes)}{" "}
                              routes.
                            </Note>
                          </Show>
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Show>
                  <TableBody>
                    <TableRow>
                      <TableCell numeric class="w-8" />
                      <TableCell class="w-full max-w-0">
                        <RouteFields
                          match={<TableLabel>Any other project</TableLabel>}
                          target={
                            props.owner ? (
                              <Select
                                label={`Default pool of ${clientName()}`}
                                size="field"
                                class="w-full"
                                value={view().defaultPool}
                                invalid={defaultNotesOf(view()).length > 0}
                                options={defaultOptions()}
                                onValueChange={(defaultPool) => {
                                  if (defaultPool === view().defaultPool)
                                    return;
                                  forget(null);
                                  editTo({ ...view(), defaultPool });
                                }}
                              />
                            ) : view().defaultPool === null ? (
                              <TableLabel>None: the launch stops</TableLabel>
                            ) : (
                              <PoolName id={view().defaultPool} mark={markOf} />
                            )
                          }
                        />
                        <Note class="mt-1">
                          {view().defaultPool === null
                            ? `The default pool: with None, a launch of ${clientName()} that no route matches stops.`
                            : `The default pool: a launch of ${clientName()} that no route matches bills it.`}
                        </Note>
                        <For each={defaultNotesOf(view())}>
                          {(text) => (
                            <FieldNote tone="danger">{text}</FieldNote>
                          )}
                        </For>
                      </TableCell>
                      <Show when={props.owner}>
                        <TableCell />
                      </Show>
                    </TableRow>
                  </TableBody>
                </Table>
              );
            }}
          </Match>
        </Switch>
      </ListPanelBody>
      <Show when={ready() === null ? undefined : stored()}>
        {(list) => (
          <ListPanelFoot>
            <div class="min-w-0 flex-1 basis-64">{status(list())}</div>
            <Switch>
              <Match when={props.owner && outcome()?._tag === "Changed"}>
                <Button variant="outline" size="sm" onClick={readAgain}>
                  Read them again
                </Button>
              </Match>
              <Match when={props.owner && edited()}>
                <span class="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={save.isPending}
                    onClick={drop}
                  >
                    Drop the edit
                  </Button>
                  <Button size="sm" disabled={save.isPending} onClick={sendNow}>
                    {save.isPending ? "Saving…" : "Save"}
                  </Button>
                </span>
              </Match>
            </Switch>
          </ListPanelFoot>
        )}
      </Show>
    </ListPanel>
  );
}

function RoutesHead(props: { readonly owner: boolean }) {
  return (
    <TableHeader from="md">
      <TableRow>
        <TableHead scope="col" numeric class="w-8">
          <span aria-hidden="true">#</span>
          <span class="sr-only">Position</span>
        </TableHead>
        <TableHead scope="col">
          <RouteFieldsHead match="Project pattern" target="Pool" />
        </TableHead>
        <Show when={props.owner}>
          <TableHead scope="col">
            <span class="sr-only">Order and removal</span>
          </TableHead>
        </Show>
      </TableRow>
    </TableHeader>
  );
}

function PoolName(props: {
  readonly id: string | null;
  readonly mark: (id: string) => JSX.Element;
}) {
  const nameOf = useNameOf();
  return (
    <Show when={props.id} fallback={<TableLabel>No pool</TableLabel>}>
      {(id) => (
        <span class="flex min-w-0 items-center gap-1.75">
          {props.mark(id())}
          <TableLabel title={id()}>{nameOf("pool", id())}</TableLabel>
        </span>
      )}
    </Show>
  );
}

function IconAction(props: {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly ref?: (element: HTMLElement) => void;
  readonly children: JSX.Element;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        ref={props.ref}
        onClick={() => props.onClick()}
        render={(rendered) => (
          <Button
            {...rendered}
            variant="ghost"
            size="icon-sm"
            aria-label={props.label}
            disabled={props.disabled ?? false}
          />
        )}
      >
        {props.children}
      </TooltipTrigger>
      <TooltipContent>{props.label}</TooltipContent>
    </Tooltip>
  );
}

function RouteSkeleton(props: { readonly owner: boolean }) {
  return (
    <TableRow aria-hidden="true">
      <TableCell numeric class="w-8">
        <Skeleton class="ml-auto w-3" />
      </TableCell>
      <TableCell class="w-full max-w-0">
        <RouteFields
          match={<Skeleton class="h-8 w-full" />}
          target={<Skeleton class="h-8 w-full" />}
        />
      </TableCell>
      <Show when={props.owner}>
        <TableCell>
          <Skeleton class="w-24" />
        </TableCell>
      </Show>
    </TableRow>
  );
}
