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
import { createMemo, For, Match, Repeat, Show, Switch } from "solid-js";
import { poolHues } from "#shared/domain/hues.ts";
import { rememberedList } from "#shared/last-list.ts";
import { useNameOf } from "#shared/names.tsx";
import { NowProvider } from "#shared/now.tsx";
import { Problem } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { switched } from "#shared/transcript/hidden.ts";
import type { Hideable } from "#shared/transcript/transcript.tsx";
import { counted } from "#shared/words.ts";
import { Conversation } from "./conversation.tsx";
import { Figures } from "./figures.tsx";
import { Header } from "./header.tsx";
import { MetadataPanel } from "./metadata.tsx";
import { ErrorPanel, ParamsPanel, ToolsPanel } from "./panels.tsx";
import { type Inspected, useInspected, usePoolList } from "./queries.ts";
import type { Tab } from "./search.ts";
import { UsagePanel } from "./usage.tsx";
import { failed, reported } from "./words.ts";

export function Request() {
  return (
    <NowProvider>
      <RequestPage />
    </NowProvider>
  );
}

const withoutSession = "request:";

function Back(props: { readonly answer: Inspected | undefined }) {
  const session = () => {
    const id = props.answer?.request.session;
    return id === undefined || id.startsWith(withoutSession) ? null : id;
  };
  return (
    <Show
      when={session()}
      fallback={
        <BackLink
          render={(rendered) => (
            <Link {...rendered} to="/sessions" search={rememberedList()} />
          )}
        >
          Sessions
        </BackLink>
      }
    >
      {(id) => (
        <BackLink
          render={(rendered) => (
            <Link
              {...rendered}
              to="/sessions/$session"
              params={{ session: id() }}
            />
          )}
        >
          Session
        </BackLink>
      )}
    </Show>
  );
}

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="The request is loading">
      <Skeleton class="mb-3 h-8 w-1/2" />
      <Skeleton class="mb-3 w-1/3" />
      <Skeleton class="mb-8 w-1/4" />
      <div class="mb-10 grid grid-cols-2 gap-2.5 @3xl:grid-cols-5">
        <Repeat count={5}>{() => <Skeleton class="h-20 w-full" />}</Repeat>
      </div>
      <Skeleton class="mb-6 h-9 w-full" />
      <Skeleton class="h-64 w-full" />
    </div>
  );
}

function Missing(props: { readonly id: string }) {
  return (
    <Page class="@container">
      <Back answer={undefined} />
      <Empty class="my-12">
        <EmptyTitle>There is no such request.</EmptyTitle>
        <EmptyDescription>
          The request log has no request with this id. It may have been
          mistyped, or the request may be older than the log keeps.
        </EmptyDescription>
        <Identifier value={props.id} label="request id" class="my-2" />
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

const isMissing = (error: unknown) =>
  Predicate.isTagged(error, "NoSuchRequestProblem");

const countOf = (count: number | undefined) =>
  count === undefined ? undefined : counted(count);

/** A tab's link is the current page only when its query matches whole, not when it is part of the current one. */
const exactly = { exact: true } as const;

const tabNames: Record<Tab, string> = {
  error: "Error",
  output: "Output",
  input: "Input",
  tools: "Tools",
  params: "Params",
  metadata: "Metadata",
  usage: "Token usage",
};

/** The tabs a request has, in order, each with what it counts: the Error tab only for a request that failed or was refused, and no count of tools a reported request cannot know. */
const tabsOf = (answer: Inspected) => {
  const input =
    answer.system === null && answer.input === null
      ? null
      : (answer.system?.length ?? 0) + (answer.input?.length ?? 0);
  const all: ReadonlyArray<{ readonly tab: Tab; readonly count?: number }> = [
    { tab: "error" },
    ...(answer.output === null
      ? [{ tab: "output" as const }]
      : [{ tab: "output" as const, count: answer.output.length }]),
    ...(input === null
      ? [{ tab: "input" as const }]
      : [{ tab: "input" as const, count: input }]),
    ...(answer.tools === null || reported(answer.request)
      ? [{ tab: "tools" as const }]
      : [{ tab: "tools" as const, count: answer.tools.length }]),
    { tab: "params" },
    { tab: "metadata" },
    { tab: "usage" },
  ];
  return failed(answer.request)
    ? all
    : all.filter((each) => each.tab !== "error");
};

function RequestPage() {
  const params = useParams({ from: "/requests/$id" });
  const search = useSearch({ from: "/requests/$id" });
  const navigate = useNavigate({ from: "/requests/$id" });
  const nameOf = useNameOf();
  const inspected = useInspected(() => params().id);
  const pools = usePoolList();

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

  const hidden = createMemo(() => new Set(search().hide ?? []));
  const switchHidden = (key: Hideable, hide: boolean) =>
    navigate({
      search: switched(key, hide),
      replace: true,
      resetScroll: false,
    });

  return (
    <Show
      when={!(inspected.isError && isMissing(inspected.error))}
      fallback={<Missing id={params().id} />}
    >
      <Page class="@container">
        <Back answer={inspected.data} />
        <Show when={inspected.isError}>
          <Problem
            title="The hub could not read this request."
            error={inspected.error}
            onRetry={() => inspected.refetch()}
          />
        </Show>
        <Show
          when={inspected.data}
          fallback={inspected.isError ? null : <Loading />}
        >
          {(answer) => (
            <Inspector
              answer={answer()}
              asked={search().tab}
              hidden={hidden()}
              onHiddenChange={switchHidden}
              markOf={markOf}
            />
          )}
        </Show>
      </Page>
    </Show>
  );
}

function Inspector(props: {
  readonly answer: Inspected;
  readonly asked: Tab | undefined;
  readonly hidden: ReadonlySet<Hideable>;
  readonly onHiddenChange: (switched: Hideable, hide: boolean) => void;
  readonly markOf: (pool: string) => JSX.Element;
}) {
  const request = () => props.answer.request;
  const tabs = createMemo(() => tabsOf(props.answer));
  const fallback = (): Tab => (failed(request()) ? "error" : "output");
  const tab = () => {
    const asked = props.asked;
    return asked !== undefined && tabs().some((each) => each.tab === asked)
      ? asked
      : fallback();
  };
  const input = () =>
    props.answer.system === null && props.answer.input === null
      ? null
      : [...(props.answer.system ?? []), ...(props.answer.input ?? [])];

  return (
    <>
      <Header answer={props.answer} markOf={props.markOf} />
      <Figures request={request()} />
      <Tabs aria-label="What the request holds" class="mb-6">
        <For each={tabs()} keyed={(each) => each.tab}>
          {(each) => (
            <TabsItem
              current={each().tab === tab()}
              count={countOf(each().count)}
              render={(rendered) => (
                <Link
                  {...rendered}
                  to="/requests/$id"
                  params={{ id: request().id }}
                  search={({ tab: _tab, ...rest }) =>
                    each().tab === fallback()
                      ? rest
                      : { ...rest, tab: each().tab }
                  }
                  activeOptions={exactly}
                  replace
                  resetScroll={false}
                />
              )}
            >
              {tabNames[each().tab]}
            </TabsItem>
          )}
        </For>
      </Tabs>
      <section aria-label={tabNames[tab()]} class="min-w-0">
        <Switch>
          <Match when={tab() === "error"}>
            <ErrorPanel request={request()} />
          </Match>
          <Match when={tab() === "output"}>
            <Conversation
              part="output"
              entries={props.answer.output}
              request={request()}
              cutCharacters={props.answer.cutCharacters}
              hidden={props.hidden}
              onHiddenChange={props.onHiddenChange}
            />
          </Match>
          <Match when={tab() === "input"}>
            <Conversation
              part="input"
              entries={input()}
              request={request()}
              cutCharacters={props.answer.cutCharacters}
              hidden={props.hidden}
              onHiddenChange={props.onHiddenChange}
            />
          </Match>
          <Match when={tab() === "tools"}>
            <ToolsPanel answer={props.answer} />
          </Match>
          <Match when={tab() === "params"}>
            <ParamsPanel answer={props.answer} />
          </Match>
          <Match when={tab() === "metadata"}>
            <MetadataPanel request={request()} />
          </Match>
          <Match when={tab() === "usage"}>
            <UsagePanel request={request()} />
          </Match>
        </Switch>
      </section>
    </>
  );
}
