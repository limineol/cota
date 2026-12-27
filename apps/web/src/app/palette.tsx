import {
  AppWindow,
  Box,
  CircleAlert,
  FolderGit2,
  GitPullRequest,
  LayoutGrid,
  List,
  MessagesSquare,
  Monitor,
  Search,
  Settings,
  SquareTerminal,
} from "@cota/ui/components/icons";
import {
  Palette,
  PaletteField,
  PaletteFoot,
  PaletteGroup,
  PaletteId,
  PaletteItem,
  PaletteList,
  PaletteMark,
  PaletteNote,
  PaletteSnippet,
} from "@cota/ui/components/palette";
import { PoolMark } from "@cota/ui/components/pool-mark";
import type { Render } from "@cota/ui/lib/render";
import { Dynamic, type JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { Effect } from "effect";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Show,
} from "solid-js";
import { type Client, useApiQuery } from "#shared/api.ts";
import { poolHues } from "#shared/domain/hues.ts";
import { type Candidate, found } from "#shared/domain/palette.ts";
import { ago } from "#shared/domain/quantities.ts";
import { marks, type Piece } from "#shared/domain/snippet.ts";
import { type Kind, useNameOf } from "#shared/names.tsx";
import { glyphOf } from "#shared/providers.tsx";
import {
  isUnreadable,
  searchQueryOf,
  UnreadableSearch,
  unreadable,
} from "#shared/search-query.ts";
import type { SessionsSearch } from "#shared/sessions-search.ts";
import { millis, plural } from "#shared/words.ts";

/** How long typing must pause before the hub is asked for sessions. */
export const typingPause = 300;

/** Sessions the palette shows of a search; the list behind "Search sessions for" has the rest. */
const sessionsShown = 8;

/** Values the palette shows to filter the sessions by; more text narrows them. */
const filtersShown = 12;

type Icon = (props: JSX.SvgSVGAttributes<SVGSVGElement>) => JSX.Element;

interface Result {
  readonly key: string;
  readonly link: Render<HTMLAnchorElement>;
  readonly icon: () => JSX.Element;
  readonly label: () => JSX.Element;
  readonly detail?: string;
  readonly secondary?: () => JSX.Element;
}

interface Group {
  readonly label: string;
  readonly results: ReadonlyArray<Result>;
  /** What the group says before its results: that they are being read, that there are none, or that the read failed. */
  readonly note?: string;
  /** What it says after them: that more are left out. */
  readonly more?: string;
}

interface Screen extends Candidate {
  readonly link: Render<HTMLAnchorElement>;
  readonly Icon: Icon;
  readonly detail?: string;
}

const screens: ReadonlyArray<Screen> = [
  {
    id: "/",
    name: "Overview",
    link: (props) => <Link {...props} to="/" />,
    Icon: LayoutGrid,
  },
  {
    id: "/sessions",
    name: "Sessions",
    link: (props) => <Link {...props} to="/sessions" />,
    Icon: MessagesSquare,
  },
  {
    id: "/board",
    name: "Board",
    link: (props) => <Link {...props} to="/board" />,
    Icon: List,
  },
  {
    id: "/pull-requests",
    name: "Pull requests",
    link: (props) => <Link {...props} to="/pull-requests" />,
    Icon: GitPullRequest,
  },
  {
    id: "/errors",
    name: "Errors",
    link: (props) => <Link {...props} to="/errors" />,
    Icon: CircleAlert,
  },
  {
    id: "/sql",
    name: "SQL",
    link: (props) => <Link {...props} to="/sql" />,
    Icon: SquareTerminal,
  },
  {
    id: "/settings",
    name: "Settings",
    link: (props) => <Link {...props} to="/settings" />,
    Icon: Settings,
  },
  {
    id: "/settings/names",
    name: "Display names",
    link: (props) => <Link {...props} to="/settings/names" />,
    Icon: Settings,
    detail: "Settings",
  },
  {
    id: "/settings/sign-ins",
    name: "Sign-ins",
    link: (props) => <Link {...props} to="/settings/sign-ins" />,
    Icon: Settings,
    detail: "Settings",
  },
  {
    id: "/settings/quota-logins",
    name: "Quota logins",
    link: (props) => <Link {...props} to="/settings/quota-logins" />,
    Icon: Settings,
    detail: "Settings",
  },
  {
    id: "/settings/routes",
    name: "Routes",
    link: (props) => <Link {...props} to="/settings/routes" />,
    Icon: Settings,
    detail: "Settings",
  },
];

type Filtered = Exclude<Kind, "pool">;

const filtered: ReadonlyArray<{
  readonly kind: Filtered;
  readonly word: string;
  readonly Icon: Icon;
}> = [
  { kind: "project", word: "Project", Icon: FolderGit2 },
  { kind: "model", word: "Model", Icon: Box },
  { kind: "client", word: "Client", Icon: AppWindow },
  { kind: "machine", word: "Machine", Icon: Monitor },
];

const filterBy: Record<Filtered, (id: string) => SessionsSearch> = {
  project: (id) => ({ project: [id] }),
  model: (id) => ({ model: [id] }),
  client: (id) => ({ client: [id] }),
  machine: (id) => ({ machine: [id] }),
};

function Pieces(props: { readonly pieces: ReadonlyArray<Piece> }) {
  return (
    <For each={props.pieces}>
      {(piece) =>
        piece.marked ? <PaletteMark>{piece.text}</PaletteMark> : piece.text
      }
    </For>
  );
}

/** The id under a name, when the text was found in the id and not in the name. */
const idLine = (name: ReadonlyArray<Piece>, id: ReadonlyArray<Piece>) =>
  id.some((piece) => piece.marked) && !name.some((piece) => piece.marked)
    ? {
        secondary: () => (
          <PaletteId>
            <Pieces pieces={id} />
          </PaletteId>
        ),
      }
    : {};

const listPools = (client: Client) => client.pools.list();

/* The facets' window defaults to the last 7 days, the sessions list's own default range, so a value leads to sessions it holds. */
const listFacets = (client: Client) => client.traffic.facets({ query: {} });

const searchSessions = (q: string) => (client: Client) =>
  Effect.gen(function* () {
    const searched = searchQueryOf(q);
    if (searched === undefined) return yield* new UnreadableSearch({ q });
    const answer = yield* client.sessions.sessions({
      query: { q: searched, limit: sessionsShown },
    });
    return { q, answer };
  });

/** The text typed, once typing has paused; null while nothing is typed. */
const usePaused = (text: Accessor<string>) => {
  const [paused, setPaused] = createSignal<string | null>(null);
  createEffect(
    () => ({ wanted: text() === "" ? null : text(), now: paused() }),
    ({ wanted, now }) => {
      if (wanted === now) return;
      const timer = setTimeout(() => setPaused(wanted), typingPause);
      return () => clearTimeout(timer);
    },
  );
  return paused;
};

const plainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

interface Placed extends Group {
  readonly placed: ReadonlyArray<{
    readonly at: number;
    readonly result: Result;
  }>;
}

function Results(props: { readonly onOpened: () => void }) {
  const [typed, setTyped] = createSignal("");
  const [chosen, setChosen] = createSignal(0);
  const now = Date.now();
  const listId = createUniqueId();
  const nameOf = useNameOf();
  const text = createMemo(() => typed().trim());
  const paused = usePaused(text);

  const pools = useApiQuery(() => ({
    key: ["palette", "pools"],
    call: listPools,
  }));
  const facets = useApiQuery(() => ({
    key: ["palette", "facets"],
    call: text() === "" ? null : listFacets,
  }));
  const sessions = useApiQuery(() => {
    const q = paused();
    return {
      key: ["palette", "sessions", q],
      call: q === null ? null : searchSessions(q),
      keepPrevious: true,
    };
  });

  const hues = createMemo(() => poolHues(pools.data?.pools ?? []));
  const providers = createMemo(
    () =>
      new Map(
        (pools.data?.pools ?? []).map((pool) => [pool.id, pool.provider]),
      ),
  );

  /** A session's first pool's mark, as the sessions list draws it beside the session. */
  const sessionMark = (pool: string | undefined) =>
    pool === undefined ? (
      <MessagesSquare />
    ) : (
      <PoolMark
        hue={hues().get(pool) ?? "neutral"}
        name={pool}
        glyph={glyphOf(providers().get(pool) ?? "")}
      />
    );

  const goTo = (): ReadonlyArray<Result> =>
    found(screens, text()).map(
      ({ candidate, name }): Result => ({
        key: candidate.id,
        link: candidate.link,
        icon: () => <Dynamic component={candidate.Icon} />,
        label: () => <Pieces pieces={name} />,
        ...(candidate.detail === undefined ? {} : { detail: candidate.detail }),
      }),
    );

  const poolGroup = (): Group => {
    const answer = pools.data;
    if (answer === undefined) {
      return {
        label: "Pools",
        results: [],
        note: pools.isError
          ? "The hub could not read the pools."
          : "Reading the pools…",
      };
    }
    const all = answer.pools;
    const results = found(
      all.map((pool) => ({ ...pool, name: nameOf("pool", pool.id) })),
      text(),
    ).map(
      ({ candidate, name, id }): Result => ({
        key: candidate.id,
        link: (rendered) => (
          <Link {...rendered} to="/" search={{ pool: candidate.id }} />
        ),
        icon: () => (
          <PoolMark
            hue={hues().get(candidate.id) ?? "neutral"}
            name={candidate.id}
            glyph={glyphOf(candidate.provider)}
          />
        ),
        label: () => <Pieces pieces={name} />,
        detail: "Overview",
        ...idLine(name, id),
      }),
    );
    return {
      label: "Pools",
      results,
      ...(all.length === 0 ? { note: "The hub has no pools." } : {}),
    };
  };

  const filterGroup = (): Group => {
    const answer = facets.data;
    if (answer === undefined) {
      return {
        label: "Filter sessions by",
        results: [],
        note: facets.isError
          ? "The hub could not read the values to filter by."
          : "Reading the values…",
      };
    }
    const all = found(
      filtered.flatMap(({ kind, word, Icon }) =>
        answer[kind].map(({ value }) => ({
          id: value,
          name: nameOf(kind, value),
          kind,
          word,
          Icon,
        })),
      ),
      text(),
    );
    const results = all.slice(0, filtersShown).map(
      ({ candidate, name, id }): Result => ({
        key: `${candidate.kind}:${candidate.id}`,
        link: (rendered) => (
          <Link
            {...rendered}
            to="/sessions"
            search={filterBy[candidate.kind](candidate.id)}
          />
        ),
        icon: () => <Dynamic component={candidate.Icon} />,
        label: () => <Pieces pieces={name} />,
        detail: candidate.word,
        ...idLine(name, id),
      }),
    );
    return {
      label: "Filter sessions by",
      results,
      ...(all.length > filtersShown
        ? {
            more: `${filtersShown} of ${all.length} shown: type more to narrow them.`,
          }
        : {}),
    };
  };

  const sessionsGroup = (): Group => {
    const typedText = text();
    const searchFor: Result = {
      key: "search",
      link: (rendered) => (
        <Link {...rendered} to="/sessions" search={{ q: typedText }} />
      ),
      icon: () => <Search />,
      label: () => <>Search sessions for “{typedText}”</>,
    };
    const q = paused();
    const searched = sessions.data;
    if (q === null || (sessions.isPending && !sessions.isError)) {
      return {
        label: "Sessions",
        results: [searchFor],
        note: "Searching the sessions…",
      };
    }
    if (sessions.isError) {
      if (isUnreadable(sessions.error, q)) {
        return { label: "Sessions", results: [], note: unreadable(q) };
      }
      return {
        label: "Sessions",
        results: [searchFor],
        note: "The hub could not search the sessions.",
      };
    }
    if (searched === undefined) {
      return {
        label: "Sessions",
        results: [searchFor],
        note: "Searching the sessions…",
      };
    }
    const { answer } = searched;
    const results = answer.sessions.map(
      (row): Result => ({
        key: row.id,
        link: (rendered) => (
          <Link
            {...rendered}
            to="/sessions/$session"
            params={{ session: row.id }}
          />
        ),
        icon: () => sessionMark(row.pools[0]),
        label: () => row.title?.text ?? row.firstPrompt ?? "Untitled session",
        detail: ago(now - millis(row.endedAt)),
        ...(row.snippet === null
          ? {}
          : {
              secondary: () => (
                <PaletteSnippet>
                  {row.snippet !== null && row.snippet.start > 0 ? "…" : null}
                  <Pieces pieces={marks(row.snippet?.text ?? "", searched.q)} />
                </PaletteSnippet>
              ),
            }),
      }),
    );
    return {
      label: "Sessions",
      results: [
        ...results,
        {
          ...searchFor,
          ...(answer.total > results.length
            ? { detail: plural(answer.total, "session") }
            : {}),
        },
      ],
      ...(results.length === 0
        ? { note: `No session mentions “${searched.q}” in the last 7 days.` }
        : {}),
    };
  };

  const groups = createMemo((): ReadonlyArray<Placed> => {
    const shown = [
      { label: "Go to", results: goTo() },
      poolGroup(),
      ...(text() === "" ? [] : [filterGroup(), sessionsGroup()]),
    ].filter((group) => group.results.length > 0 || group.note !== undefined);
    let at = 0;
    return shown.map((group) => ({
      ...group,
      placed: group.results.map((result) => ({ at: at++, result })),
    }));
  });

  const count = () =>
    groups().reduce((sum, group) => sum + group.results.length, 0);
  const active = createMemo(() => Math.min(chosen(), count() - 1));
  const optionId = (index: number) => `${listId}-option-${index}`;

  createEffect(active, (at) => {
    if (at < 0) return;
    document.getElementById(optionId(at))?.scrollIntoView({ block: "nearest" });
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const last = count() - 1;
    if (last < 0) return;
    const at = active();
    const moves: Record<string, number> = {
      ArrowDown: at === last ? 0 : at + 1,
      ArrowUp: at <= 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      setChosen(next);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      document.getElementById(optionId(at))?.click();
    }
  };

  return (
    <>
      <PaletteField
        aria-label="Search"
        aria-controls={listId}
        aria-expanded={count() > 0 ? "true" : "false"}
        aria-activedescendant={active() < 0 ? undefined : optionId(active())}
        closeLabel="Close the search"
        placeholder="Go to a screen, a pool, a filter or a session"
        value={typed()}
        onInput={(event) => {
          setTyped(event.currentTarget.value);
          setChosen(0);
        }}
        onKeyDown={onKeyDown}
      />
      <PaletteList id={listId} aria-label="Results" empty={count() === 0}>
        <For each={groups()}>
          {(group) => (
            <PaletteGroup label={group.label}>
              <Show when={group.note}>
                {(note) => <PaletteNote>{note()}</PaletteNote>}
              </Show>
              <For each={group.placed}>
                {({ at, result }) => (
                  <PaletteItem
                    id={optionId(at)}
                    active={at === active()}
                    render={result.link}
                    icon={result.icon()}
                    {...(result.detail === undefined
                      ? {}
                      : { detail: result.detail })}
                    {...(result.secondary === undefined
                      ? {}
                      : { secondary: result.secondary() })}
                    onPointerMove={() => {
                      if (at !== active()) setChosen(at);
                    }}
                    onClick={(event: MouseEvent) => {
                      if (plainClick(event)) props.onOpened();
                    }}
                  >
                    {result.label()}
                  </PaletteItem>
                )}
              </For>
              <Show when={group.more}>
                {(more) => <PaletteNote>{more()}</PaletteNote>}
              </Show>
            </PaletteGroup>
          )}
        </For>
      </PaletteList>
      <PaletteFoot
        end={count() === 0 ? "No results" : plural(count(), "result")}
      />
    </>
  );
}

/** The command palette over every screen: the screens, the pools, the values to filter the sessions by, and the hub's search of the sessions. */
export function CommandPalette(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  return (
    <Palette open={props.open} onOpenChange={props.onOpenChange} label="Search">
      <Results onOpened={() => props.onOpenChange(false)} />
    </Palette>
  );
}
