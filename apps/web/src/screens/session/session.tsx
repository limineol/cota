import { BackLink } from "@cota/ui/components/back-link";
import { buttonVariants } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { Identifier } from "@cota/ui/components/identifier";
import { Page } from "@cota/ui/components/page";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Tabs, TabsItem } from "@cota/ui/components/tabs";
import type { JSX } from "@solidjs/web";
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/solid-router";
import { Predicate } from "effect";
import { createEffect, createMemo, createSignal, Repeat, Show } from "solid-js";
import { poolHues } from "#shared/domain/hues.ts";
import { rememberedList } from "#shared/last-list.ts";
import { useNameOf } from "#shared/names.tsx";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { TranscriptControls } from "#shared/transcript/controls.tsx";
import { switched } from "#shared/transcript/hidden.ts";
import {
  type Expansion,
  type Hideable,
  hiddenCounts,
} from "#shared/transcript/transcript.tsx";
import { counted } from "#shared/words.ts";
import { Conversation } from "./conversation.tsx";
import { Figures } from "./figures.tsx";
import { Header } from "./header.tsx";
import {
  type RequestSummary,
  type SessionAnswer,
  usePoolList,
  useSession,
} from "./queries.ts";
import { listedOf, Requests, rowIdOf, shownAtOnce } from "./requests.tsx";
import {
  type Outcome,
  outcomes,
  type Role,
  roles,
  type SessionSearch,
} from "./search.ts";
import { Timeline } from "./timeline.tsx";

export function Session() {
  return (
    <NowProvider>
      <SessionPage />
    </NowProvider>
  );
}

function Back() {
  return (
    <BackLink
      render={(rendered) => (
        <Link {...rendered} to="/sessions" search={rememberedList()} />
      )}
    >
      Sessions
    </BackLink>
  );
}

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="The session is loading">
      <Skeleton class="mb-3 h-8 w-2/3" />
      <Skeleton class="mb-3 w-1/3" />
      <Skeleton class="mb-8 w-1/2" />
      <div class="mb-10 grid grid-cols-2 gap-2.5 @3xl:grid-cols-4 @7xl:grid-cols-8">
        <Repeat count={8}>{() => <Skeleton class="h-20 w-full" />}</Repeat>
      </div>
      <Skeleton class="mb-10 h-48 w-full" />
    </div>
  );
}

function Missing(props: { readonly session: string }) {
  return (
    <Page class="@container">
      <Back />
      <Empty class="my-12">
        <EmptyTitle>There is no such session.</EmptyTitle>
        <EmptyDescription>
          No request in the request log carries this session id. It may have
          been mistyped, or its requests may be older than the log keeps.
        </EmptyDescription>
        <Identifier value={props.session} label="session id" class="my-2" />
        <Link
          to="/sessions"
          search={rememberedList()}
          role="button"
          data-slot="button"
          class={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Back to the sessions
        </Link>
      </Empty>
    </Page>
  );
}

/** A tab's link is the current page only when its query matches whole, not when it is part of the current one. */
const exactly = { exact: true } as const;

const isMissing = (error: unknown) =>
  Predicate.isTagged(error, "NoSuchSessionProblem");

function SessionPage() {
  const params = useParams({ from: "/sessions/$session" });
  const now = useNow();
  const nameOf = useNameOf();
  const search = useSearch({ from: "/sessions/$session" });
  const navigate = useNavigate({ from: "/sessions/$session" });
  const detail = useSession(() => params().session);
  const pools = usePoolList();
  const tab = createMemo(() => search().tab ?? "conversation");
  const role = () => search().role ?? [];
  const outcome = () => search().outcome ?? [];
  const [shown, setShown] = createSignal(shownAtOnce);
  const [marked, setMarked] = createSignal<{
    readonly request: string;
    readonly count: number;
  } | null>(null);
  let focusing: string | null = null;

  createEffect(
    () => ({ tab: tab(), marked: marked() }),
    (asked) => {
      if (asked.tab !== "requests" || asked.marked === null) return;
      if (focusing !== asked.marked.request) return;
      const link = document.getElementById(rowIdOf(asked.marked.request));
      if (link === null) return;
      focusing = null;
      link.scrollIntoView({ block: "center", behavior: "smooth" });
      link.focus({ preventScroll: true });
    },
  );

  const hidden = createMemo(() => new Set(search().hide ?? []));
  const [expansion, setExpansion] = createSignal<Expansion>({ open: false });

  const choose = (change: (previous: SessionSearch) => SessionSearch) =>
    navigate({ search: change, replace: true, resetScroll: false });

  const switchHidden = (key: Hideable, hide: boolean) =>
    choose(switched(key, hide));

  const chooseRole = (each: Role, on: boolean) => {
    setShown(shownAtOnce);
    choose(({ role: before = [], ...rest }) => {
      const after = roles.filter((value) =>
        value === each ? on : before.includes(value),
      );
      return after.length === 0 ? rest : { ...rest, role: after };
    });
  };

  const chooseOutcome = (each: Outcome, on: boolean) => {
    setShown(shownAtOnce);
    choose(({ outcome: before = [], ...rest }) => {
      const after = outcomes.filter((value) =>
        value === each ? on : before.includes(value),
      );
      return after.length === 0 ? rest : { ...rest, outcome: after };
    });
  };

  const reset = () => {
    setShown(shownAtOnce);
    choose(({ role: _role, outcome: _outcome, ...rest }) => rest);
  };

  const activate = (request: RequestSummary) => {
    const keptRole = role().includes(request.requestRole) ? role() : [];
    const keptOutcome = outcome().includes(request.outcome) ? outcome() : [];
    const at = listedOf(
      detail.data?.requests ?? [],
      keptRole,
      keptOutcome,
    ).findIndex((each) => each.id === request.id);
    const kept = keptRole === role() && keptOutcome === outcome();
    setShown((before) =>
      Math.max(
        kept ? before : shownAtOnce,
        Math.ceil((at + 1) / shownAtOnce) * shownAtOnce,
      ),
    );
    navigate({
      search: ({ role: _role, outcome: _outcome, ...rest }) => ({
        ...rest,
        tab: "requests",
        ...(keptRole.length === 0 ? {} : { role: keptRole }),
        ...(keptOutcome.length === 0 ? {} : { outcome: keptOutcome }),
      }),
      resetScroll: false,
    });
    focusing = request.id;
    setMarked((before) => ({
      request: request.id,
      count: (before?.count ?? 0) + 1,
    }));
  };

  const hues = createMemo(() =>
    poolHues((pools.data?.pools ?? []).map((pool) => pool.id)),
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
  const markOf = (pool: string): JSX.Element => (
    <PoolMark
      hue={hues().get(pool) ?? "neutral"}
      name={nameOf("pool", pool)}
      glyph={glyphs().get(pool)}
    />
  );

  const hueOf = (answer: SessionAnswer) => {
    const [onlyPool] = answer.session.pools;
    return answer.session.pools.length === 1 && onlyPool !== undefined
      ? (hues().get(onlyPool) ?? "neutral")
      : "neutral";
  };

  return (
    <Show
      when={!(detail.isError && isMissing(detail.error))}
      fallback={<Missing session={params().session} />}
    >
      <Page class="@container">
        <Back />
        <Show when={detail.isError}>
          <Problem
            title="The hub could not read this session."
            error={detail.error}
            onRetry={() => detail.refetch()}
          />
        </Show>
        <Show when={detail.data} fallback={detail.isError ? null : <Loading />}>
          {(answer) => {
            const controls = createMemo(() => {
              const transcript = answer().transcript;
              return tab() === "conversation" && transcript !== null ? (
                <TranscriptControls
                  counts={hiddenCounts(transcript.entries)}
                  hidden={hidden()}
                  onHiddenChange={switchHidden}
                  onExpansion={setExpansion}
                />
              ) : null;
            });
            return (
              <>
                <Header row={answer().session} markOf={markOf} />
                <Figures answer={answer()} now={now()} />
                <Timeline
                  requests={answer().requests}
                  segments={answer().segments}
                  hue={hueOf(answer())}
                  now={now()}
                  onActivate={activate}
                />
                <Tabs
                  aria-label="What the session holds"
                  class="mt-10 mb-6 wide:mt-14"
                  end={controls()}
                >
                  <TabsItem
                    current={tab() === "conversation"}
                    render={(rendered) => (
                      <Link
                        {...rendered}
                        from="/sessions/$session"
                        to="/sessions/$session"
                        params={{ session: params().session }}
                        search={({ tab: _tab, ...rest }) => rest}
                        activeOptions={exactly}
                        replace
                        resetScroll={false}
                      />
                    )}
                  >
                    Conversation
                  </TabsItem>
                  <TabsItem
                    current={tab() === "requests"}
                    count={counted(answer().requests.length)}
                    render={(rendered) => (
                      <Link
                        {...rendered}
                        from="/sessions/$session"
                        to="/sessions/$session"
                        params={{ session: params().session }}
                        search={(previous) => ({
                          ...previous,
                          tab: "requests",
                        })}
                        activeOptions={exactly}
                        replace
                        resetScroll={false}
                      />
                    )}
                  >
                    Requests
                  </TabsItem>
                </Tabs>
                <Show
                  when={tab() === "conversation"}
                  fallback={
                    <Requests
                      requests={answer().requests}
                      requestsCut={answer().requestsCut}
                      role={role()}
                      outcome={outcome()}
                      onRoleChange={chooseRole}
                      onOutcomeChange={chooseOutcome}
                      onReset={reset}
                      shown={shown()}
                      onShowMore={() =>
                        setShown((before) => before + shownAtOnce)
                      }
                      marked={marked()?.request ?? null}
                    />
                  }
                >
                  <Conversation
                    answer={answer()}
                    now={now()}
                    hidden={hidden()}
                    expansion={expansion()}
                  />
                </Show>
              </>
            );
          }}
        </Show>
      </Page>
    </Show>
  );
}
