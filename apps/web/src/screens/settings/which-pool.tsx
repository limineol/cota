import { Button } from "@cota/ui/components/button";
import { FieldNote } from "@cota/ui/components/field-note";
import { Input } from "@cota/ui/components/input";
import {
  ListPanel,
  ListPanelHead,
  ListPanelInset,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import { Subheading } from "@cota/ui/components/page";
import { PoolMark } from "@cota/ui/components/pool-mark";
import { Skeleton } from "@cota/ui/components/skeleton";
import { Effect } from "effect";
import {
  createMemo,
  createSignal,
  createUniqueId,
  Match,
  Switch,
} from "solid-js";
import { type Client, useApiQuery } from "#shared/api.ts";
import { poolHues } from "#shared/domain/hues.ts";
import type { RoutedClient } from "#shared/domain/routes.ts";
import { useNameOf } from "#shared/names.tsx";
import { problemOf } from "#shared/problem.tsx";
import { glyphOf } from "#shared/providers.tsx";
import { usePools } from "./queries.ts";

/** A project's longest, as the hub takes one. */
const longestProject = 200;

const ask = (client: RoutedClient, project: string) => (api: Client) =>
  api.routes.answer({ query: { client, project } }).pipe(
    Effect.map((answer) => ({ _tag: "Answer", answer }) as const),
    Effect.catchTag("NoRouteProblem", () =>
      Effect.succeed({ _tag: "NoRoute" } as const),
    ),
    Effect.catchTag("RoutePoolGoneProblem", (gone) =>
      Effect.succeed({ _tag: "Gone", detail: problemOf(gone) } as const),
    ),
  );

/** "Which pool would a project bill?": the hub's answer for one launch of the client, from the routes as saved. */
export function WhichPool(props: {
  readonly client: RoutedClient;
  readonly project: string;
  readonly edited: boolean;
  readonly onAsk: (project: string) => void;
}) {
  const title = createUniqueId();
  const nameOf = useNameOf();
  const clientName = () => nameOf("client", props.client);
  const [typed, setTyped] = createSignal(() => props.project);
  const answer = useApiQuery(() => ({
    key: ["settings", "route", props.client, props.project],
    call: props.project === "" ? null : ask(props.client, props.project),
  }));
  const pools = usePools();
  const hues = createMemo(() =>
    poolHues((pools.data?.pools ?? []).map((pool) => pool.id)),
  );
  const quoted = () => `“${props.project}”`;
  const found = () => {
    const data = answer.data;
    return data?._tag === "Answer" ? data.answer : undefined;
  };
  const why = (chosen: NonNullable<ReturnType<typeof found>>) =>
    chosen.by === "route" && chosen.route !== null
      ? `Route ${chosen.route.position}, ${chosen.route.pattern}, is the first to match ${quoted()}.`
      : chosen.by === "default"
        ? `No route matches ${quoted()}, so the default pool answers.`
        : `Named for this launch, whatever the routes.`;
  const gone = () => {
    const data = answer.data;
    return data?._tag === "Gone" ? data : undefined;
  };

  return (
    <ListPanel aria-labelledby={title}>
      <ListPanelHead>
        <div class="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
          <Subheading level={2} id={title}>
            Which pool would a project bill?
          </Subheading>
          <Note>
            The hub's answer to a launch of {clientName()}, from the routes as
            saved{props.edited ? ", not the edit above" : ""}.
          </Note>
        </div>
      </ListPanelHead>
      <ListPanelInset>
        <div class="flex flex-col gap-3">
          <form
            class="flex max-w-lg items-center gap-1.5"
            aria-label="Which pool would a project bill?"
            onSubmit={(event) => {
              event.preventDefault();
              props.onAsk(typed().trim());
            }}
          >
            <Input
              aria-label="Project"
              placeholder="acme/api"
              value={typed()}
              maxlength={longestProject}
              spellcheck={false}
              autocomplete="off"
              onInput={(event) => setTyped(event.currentTarget.value)}
            />
            <Button type="submit" variant="outline">
              Ask
            </Button>
          </form>
          <Switch>
            <Match when={props.project === ""}>
              <Note>
                Name a project as a launch reads it, such as acme/api, to see
                the pool a launch of {clientName()} there bills.
              </Note>
            </Match>
            <Match when={answer.isError}>
              <div class="flex flex-col items-start gap-2">
                <FieldNote tone="danger" class="mt-0">
                  The hub could not answer: {problemOf(answer.error)}
                </FieldNote>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => answer.refetch()}
                >
                  Try again
                </Button>
              </div>
            </Match>
            <Match when={answer.data === undefined}>
              <div class="flex flex-col gap-1.5" aria-busy="true">
                <Skeleton class="h-4 w-40" />
                <Skeleton class="w-64" />
              </div>
            </Match>
            <Match when={answer.data?._tag === "NoRoute"}>
              <FieldNote class="mt-0">
                No route of {clientName()} matches {quoted()}, and{" "}
                {clientName()} has no default pool: a launch there stops.
              </FieldNote>
            </Match>
            <Match when={gone()}>
              {(said) => (
                <div class="flex flex-col gap-0.5">
                  <FieldNote tone="danger" class="mt-0">
                    The route that answers {quoted()} names a pool{" "}
                    {clientName()} cannot bill now, so a launch there stops
                    until the route is changed.
                  </FieldNote>
                  <Note>{said().detail}</Note>
                </div>
              )}
            </Match>
            <Match when={found()}>
              {(found) => (
                <div class="flex flex-col gap-0.5" role="status">
                  <span class="flex min-w-0 items-center gap-1.75">
                    <PoolMark
                      hue={hues().get(found().pool.id) ?? "neutral"}
                      name={nameOf("pool", found().pool.id)}
                      glyph={glyphOf(found().pool.provider)}
                    />
                    <span title={found().pool.id}>
                      {nameOf("pool", found().pool.id)}
                    </span>
                  </span>
                  <Note>{why(found())}</Note>
                </div>
              )}
            </Match>
          </Switch>
        </div>
      </ListPanelInset>
    </ListPanel>
  );
}
