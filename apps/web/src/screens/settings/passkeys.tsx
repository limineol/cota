import { Button } from "@cota/ui/components/button";
import { Confirm } from "@cota/ui/components/confirm";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FieldNote } from "@cota/ui/components/field-note";
import { KeyRound } from "@cota/ui/components/icons";
import {
  ListPanel,
  ListPanelBody,
  ListPanelFoot,
  ListPanelHead,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import { Subheading } from "@cota/ui/components/page";
import { Skeleton } from "@cota/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLabel,
  TableRow,
  TableSecondary,
} from "@cota/ui/components/table";
import { TableItem, TableMore } from "@cota/ui/components/table-more";
import { Effect } from "effect";
import {
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Match,
  Repeat,
  Show,
  Switch,
} from "solid-js";
import { type Client, useApiMutation } from "#shared/api.ts";
import { ago } from "#shared/domain/quantities.ts";
import { userAgentInWords } from "#shared/domain/user-agent.ts";
import { removalsOf } from "#shared/domain/ways-in.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { type Passkeys as Browser, usePasskeys } from "#shared/passkeys.ts";
import { Problem, problemOf } from "#shared/problem.tsx";
import { millis, plural, when } from "#shared/words.ts";
import {
  type Passkey,
  readWaysInAgain,
  useKeptPasskeys,
  useOwnerPassword,
} from "./queries.ts";

type Added =
  | { readonly _tag: "Made" }
  | { readonly _tag: "Cancelled" }
  | { readonly _tag: "Exists" }
  | { readonly _tag: "NotHere" }
  | { readonly _tag: "Refused" }
  | { readonly _tag: "Failed"; readonly message: string };

const add =
  (browser: Browser) =>
  (client: Client): Effect.Effect<Added, unknown> =>
    Effect.gen(function* () {
      const options = yield* client["sign-in"]
        .preparePasskey()
        .pipe(Effect.catchTag("NotAPasskeyOrigin", () => Effect.succeed(null)));
      if (options === null) return { _tag: "NotHere" };
      const made = yield* Effect.promise(() => browser.make(options));
      if (made._tag !== "Answered") return made;
      return yield* client["sign-in"]
        .makePasskey({ payload: made.answer })
        .pipe(
          Effect.as<Added>({ _tag: "Made" }),
          Effect.catchTag("PasskeyNotMade", () =>
            Effect.succeed<Added>({ _tag: "Refused" }),
          ),
          Effect.catchTag("PasskeyExists", () =>
            Effect.succeed<Added>({ _tag: "Exists" }),
          ),
        );
    });

type Removed =
  | { readonly _tag: "Removed" }
  | { readonly _tag: "LastWayIn" }
  | { readonly _tag: "Gone" };

const remove = (id: Passkey["id"]) => (client: Client) =>
  client["sign-in"].removePasskey({ params: { id } }).pipe(
    Effect.as<Removed>({ _tag: "Removed" }),
    Effect.catchTag("LastWayIn", () =>
      Effect.succeed<Removed>({ _tag: "LastWayIn" }),
    ),
    Effect.catchTag("NoSuchPasskey", () =>
      Effect.succeed<Removed>({ _tag: "Gone" }),
    ),
  );

const hostOf = (origin: string) => URL.parse(origin)?.host ?? origin;

const skeletonRows = 2;

/** The owner's passkeys: each where it was made, added and removed in place, never the last way in. */
export function Passkeys(props: { readonly owner: boolean }) {
  return (
    <NowProvider>
      <PasskeysList owner={props.owner} />
    </NowProvider>
  );
}

function PasskeysList(props: { readonly owner: boolean }) {
  const title = createUniqueId();
  const now = useNow();
  const browser = usePasskeys();
  const list = useKeptPasskeys(() => props.owner);
  const kept = useOwnerPassword(() => props.owner);
  const adding = useApiMutation(
    (_: undefined) => add(browser),
    async (added, queries) => {
      if (added._tag === "Made" || added._tag === "Exists") {
        await readWaysInAgain(queries);
      }
    },
  );

  const heading = () => (
    <Subheading level={2} id={title}>
      Passkeys
    </Subheading>
  );

  const passkeys = () => list.data?.passkeys;
  const removable = createMemo(() => {
    const all = passkeys();
    return all === undefined || kept.data === undefined
      ? false
      : removalsOf(kept.data.source, all.length).removePasskey;
  });
  const notHere = () => !browser.offered || adding.data?._tag === "NotHere";

  const summary = () => {
    const all = passkeys();
    if (all === undefined) return null;
    if (all.length === 0) {
      return "None yet. A passkey signs in with this browser, a phone or a password manager: there is nothing to guess, and nothing to pause after wrong guesses.";
    }
    if (!removable() && kept.data !== undefined) {
      return `${plural(all.length, "passkey")}. It is the hub's only way in, so it cannot be removed until a password is set or another passkey is added.`;
    }
    return `${plural(all.length, "passkey")}, newest first.`;
  };

  const failedToAdd = () => {
    const data = adding.data;
    return data?._tag === "Failed" ? data : undefined;
  };

  const empty = () => passkeys()?.length === 0;

  return (
    <Show
      when={props.owner}
      fallback={
        <ListPanel aria-labelledby={title}>
          <ListPanelHead>{heading()}</ListPanelHead>
          <ListPanelBody>
            <Empty>
              <EmptyTitle>
                A reader key cannot see the owner's passkeys.
              </EmptyTitle>
              <EmptyDescription>
                Passkeys are the owner's alone: sign in as the owner to list,
                add and remove them.
              </EmptyDescription>
            </Empty>
          </ListPanelBody>
        </ListPanel>
      }
    >
      <ListPanel aria-labelledby={title}>
        <ListPanelHead alone={empty()} class="min-h-13 items-center">
          <div class="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
            {heading()}
            <Show
              when={passkeys() !== undefined}
              fallback={
                <Show when={!list.isError}>
                  <Skeleton class="mt-1 w-56" />
                </Show>
              }
            >
              <Note>{summary()}</Note>
            </Show>
          </div>
          <Show when={!list.isError && !notHere()}>
            <Button
              variant="outline"
              size="sm"
              disabled={adding.isPending}
              onClick={() => adding.mutate(undefined)}
            >
              <KeyRound data-icon="inline-start" />
              {adding.isPending ? "Waiting for the browser…" : "Add a passkey"}
            </Button>
          </Show>
          <Switch>
            <Match when={notHere()}>
              <Note class="basis-full">
                This address cannot have a passkey: a browser offers passkeys
                only over https at a host name, or on localhost, and this page
                is at {browser.address}.
              </Note>
            </Match>
            <Match when={adding.isError}>
              <FieldNote tone="danger" class="basis-full">
                No passkey was made: {problemOf(adding.error)}
              </FieldNote>
            </Match>
            <Match when={adding.data?._tag === "Made"}>
              <FieldNote class="basis-full">Added.</FieldNote>
            </Match>
            <Match when={adding.data?._tag === "Cancelled"}>
              <FieldNote class="basis-full">
                No passkey was made: the browser's prompt was closed.
              </FieldNote>
            </Match>
            <Match when={adding.data?._tag === "Exists"}>
              <FieldNote class="basis-full">
                This browser, or its password manager, holds a passkey for this
                hub already.
              </FieldNote>
            </Match>
            <Match when={adding.data?._tag === "Refused"}>
              <FieldNote tone="danger" class="basis-full">
                The hub did not take the passkey: the browser's answer made
                none. Add it again.
              </FieldNote>
            </Match>
            <Match when={failedToAdd()}>
              {(failed) => (
                <FieldNote tone="danger" class="basis-full">
                  No passkey was made: {failed().message}
                </FieldNote>
              )}
            </Match>
          </Switch>
        </ListPanelHead>
        <Show when={!empty()}>
          <ListPanelBody>
            <Switch>
              <Match when={list.isError}>
                <Problem
                  inside
                  title="The hub could not list the passkeys."
                  error={list.error}
                  onRetry={() => list.refetch()}
                />
              </Match>
              <Match when={passkeys() === undefined}>
                <Table aria-label="Passkeys loading">
                  <PasskeysHead />
                  <TableBody>
                    <Repeat count={skeletonRows}>
                      {() => <PasskeySkeleton />}
                    </Repeat>
                  </TableBody>
                </Table>
              </Match>
              <Match when={passkeys()}>
                {(all) => (
                  <Table aria-label="Passkeys">
                    <PasskeysHead />
                    <For each={all()} keyed={(passkey) => passkey.id}>
                      {(passkey) => (
                        <PasskeyItem
                          passkey={passkey()}
                          removable={removable()}
                          now={now()}
                        />
                      )}
                    </For>
                  </Table>
                )}
              </Match>
            </Switch>
          </ListPanelBody>
        </Show>
        <Show when={!empty() && passkeys()}>
          {(all) => (
            <ListPanelFoot>
              <span>{plural(all().length, "passkey")}</span>
              <Note>
                A passkey signs in only at the address it was made at, and is
                named for the browser that made it.
              </Note>
            </ListPanelFoot>
          )}
        </Show>
      </ListPanel>
    </Show>
  );
}

function PasskeysHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Made in</TableHead>
        <TableHead scope="col" from="md">
          Address
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Made
        </TableHead>
        <TableHead scope="col" numeric from="lg">
          Last used
        </TableHead>
        <TableHead scope="col">
          <span class="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PasskeyItem(props: {
  readonly passkey: Passkey;
  readonly removable: boolean;
  readonly now: number;
}) {
  const [asking, setAsking] = createSignal(false);
  const removing = useApiMutation(
    (_: undefined) => remove(props.passkey.id),
    async (_, queries) => readWaysInAgain(queries),
  );
  const words = () =>
    userAgentInWords(props.passkey.userAgent) ?? "An unknown browser";
  const host = () => hostOf(props.passkey.origin);
  const made = () => millis(props.passkey.createdAt);
  const used = () =>
    props.passkey.lastUsedAt === null ? null : millis(props.passkey.lastUsedAt);
  const usedWords = () => {
    const at = used();
    return at === null ? "never used" : `used ${ago(props.now - at)}`;
  };

  const refused = () => {
    if (removing.isError) return `Not removed: ${problemOf(removing.error)}`;
    if (removing.data?._tag === "LastWayIn") {
      return "Not removed: it is the last way in now, as the password was turned off from another browser.";
    }
    return null;
  };

  return (
    <TableItem>
      <TableRow>
        <TableCell class="w-full max-w-0">
          <TableLabel title={props.passkey.userAgent}>{words()}</TableLabel>
          <TableSecondary
            title={props.passkey.userAgent}
            class="hidden @2xl/panel:block"
          >
            {props.passkey.userAgent === ""
              ? "No user agent was sent"
              : props.passkey.userAgent}
          </TableSecondary>
          <TableSecondary class="@2xl/panel:hidden">
            {host()} · {usedWords()}
          </TableSecondary>
          <Show when={refused()}>
            {(words) => <FieldNote tone="danger">{words()}</FieldNote>}
          </Show>
        </TableCell>
        <TableCell from="md">{host()}</TableCell>
        <TableCell numeric from="md">
          {when(made(), props.now)}
        </TableCell>
        <TableCell numeric from="lg">
          <Show when={used()} fallback="Never">
            {(at) => (
              <span title={when(at(), props.now)}>{ago(props.now - at())}</span>
            )}
          </Show>
        </TableCell>
        <TableCell numeric class="w-28 min-w-32">
          <Switch>
            <Match when={!props.removable}>
              <Note>The only way in</Note>
            </Match>
            <Match when={!asking()}>
              <Button
                variant="outline"
                size="sm"
                disabled={removing.isPending}
                aria-label={`Remove the passkey made in ${words()} at ${host()}`}
                onClick={() => {
                  removing.reset();
                  setAsking(true);
                }}
              >
                {removing.isPending ? "Removing…" : "Remove"}
              </Button>
            </Match>
          </Switch>
        </TableCell>
      </TableRow>
      <Show when={asking()}>
        <TableMore columns={5}>
          <Confirm
            question={`Remove the passkey made in ${words()}? It no longer signs in to this hub; the browser or password manager keeps its copy until it is deleted there.`}
            confirm="Remove it"
            cancel="Keep it"
            pending={removing.isPending}
            onCancel={() => setAsking(false)}
            onConfirm={() =>
              removing.mutate(undefined, {
                onSuccess: () => setAsking(false),
                onError: () => setAsking(false),
              })
            }
          />
        </TableMore>
      </Show>
    </TableItem>
  );
}

function PasskeySkeleton() {
  return (
    <TableRow aria-hidden="true">
      <TableCell class="w-full max-w-0">
        <Skeleton class="h-3.5 w-36" />
        <Skeleton class="mt-2 w-3/5" />
      </TableCell>
      <TableCell from="md">
        <Skeleton class="w-24" />
      </TableCell>
      <TableCell numeric from="md">
        <Skeleton class="ml-auto w-20" />
      </TableCell>
      <TableCell numeric from="lg">
        <Skeleton class="ml-auto w-14" />
      </TableCell>
      <TableCell numeric class="w-28" />
    </TableRow>
  );
}
