import { Badge } from "@cota/ui/components/badge";
import { Button } from "@cota/ui/components/button";
import { Confirm } from "@cota/ui/components/confirm";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FieldNote } from "@cota/ui/components/field-note";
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
import { useApiMutation } from "#shared/api.ts";
import { ago, span } from "#shared/domain/quantities.ts";
import { userAgentInWords } from "#shared/domain/user-agent.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { Problem, problemOf } from "#shared/problem.tsx";
import { counted, millis, plural, when } from "#shared/words.ts";
import { readSignInsAgain, type SignIn, useSignIns } from "./queries.ts";

const skeletonRows = 3;

/** The owner's sign-ins: this browser's first, then the others newest first, each ended in place. */
export function SignIns(props: { readonly owner: boolean }) {
  return (
    <NowProvider>
      <SignInsList owner={props.owner} />
    </NowProvider>
  );
}

function SignInsList(props: { readonly owner: boolean }) {
  const title = createUniqueId();
  const now = useNow();
  const list = useSignIns(() => props.owner);
  const [asking, setAsking] = createSignal(false);
  const [ended, setEnded] = createSignal<number | null>(null);
  const endOthers = useApiMutation(
    (_: undefined) => (client) => client["sign-in"].revokeOtherSignIns(),
    async (_, queries) => readSignInsAgain(queries),
  );

  const ordered = createMemo(() => {
    const signIns = list.data?.signIns;
    return signIns === undefined
      ? undefined
      : [
          ...signIns.filter((signIn) => signIn.current),
          ...signIns.filter((signIn) => !signIn.current),
        ];
  });
  const others = () =>
    ordered()?.filter((signIn) => !signIn.current).length ?? 0;

  const summary = () => {
    if (ordered() === undefined) return null;
    if (others() === 0) return "Only this browser is signed in.";
    return `This browser and ${plural(others(), "other")}, newest first.`;
  };

  const saidAtTop = () => {
    const count = ended();
    return count === null
      ? summary()
      : `${plural(count, "sign-in")} ended. ${summary() ?? ""}`;
  };

  return (
    <ListPanel aria-labelledby={title}>
      <Show
        when={props.owner}
        fallback={
          <>
            <ListPanelHead>
              <Subheading level={2} id={title}>
                Sign-ins
              </Subheading>
            </ListPanelHead>
            <ListPanelBody>
              <Empty>
                <EmptyTitle>
                  A reader key cannot see the owner's sign-ins.
                </EmptyTitle>
                <EmptyDescription>
                  Sign-ins are the owner's alone: sign in with the owner
                  password to list the browsers signed in and end them.
                </EmptyDescription>
              </Empty>
            </ListPanelBody>
          </>
        }
      >
        <ListPanelHead class="min-h-13 items-center">
          <div class="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
            <Subheading level={2} id={title}>
              Sign-ins
            </Subheading>
            <Note>{saidAtTop()}</Note>
          </div>
          <Show when={!list.isError}>
            <Show
              when={asking()}
              fallback={
                <>
                  <Show when={others() > 0}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        endOthers.reset();
                        setAsking(true);
                      }}
                    >
                      End all others ({counted(others())})
                    </Button>
                  </Show>
                  <Show when={endOthers.isError}>
                    <FieldNote tone="danger" class="basis-full">
                      The other sign-ins were not ended:{" "}
                      {problemOf(endOthers.error)}
                    </FieldNote>
                  </Show>
                </>
              }
            >
              <Confirm
                class="basis-full"
                question={`End the ${plural(others(), "other sign-in")}? ${others() === 1 ? "That browser signs" : "Those browsers sign"} in again with the owner password to read the hub.`}
                confirm={others() === 1 ? "End it" : "End them"}
                cancel={others() === 1 ? "Keep it" : "Keep them"}
                pending={endOthers.isPending}
                onCancel={() => setAsking(false)}
                onConfirm={() =>
                  endOthers.mutate(undefined, {
                    onSuccess: (answer) => {
                      setAsking(false);
                      setEnded(answer.revoked);
                    },
                    onError: () => setAsking(false),
                  })
                }
              />
            </Show>
          </Show>
        </ListPanelHead>
        <ListPanelBody>
          <Switch>
            <Match when={list.isError}>
              <Problem
                inside
                title="The hub could not list the sign-ins."
                error={list.error}
                onRetry={() => list.refetch()}
              />
            </Match>
            <Match when={ordered() === undefined}>
              <Table aria-label="Sign-ins loading">
                <SignInsHead />
                <TableBody>
                  <Repeat count={skeletonRows}>
                    {() => <SignInSkeleton />}
                  </Repeat>
                </TableBody>
              </Table>
            </Match>
            <Match when={ordered()}>
              {(signIns) => (
                <Table aria-label="Sign-ins">
                  <SignInsHead />
                  <TableBody>
                    <For each={signIns()} keyed={(signIn) => signIn.id}>
                      {(signIn) => <SignInItem signIn={signIn()} now={now()} />}
                    </For>
                  </TableBody>
                </Table>
              )}
            </Match>
          </Switch>
        </ListPanelBody>
        <ListPanelFoot>
          <span>
            <Show when={ordered()}>
              {(signIns) => <>{plural(signIns().length, "sign-in")}</>}
            </Show>
          </span>
          <Note>A sign-in lasts 30 days from when it was made.</Note>
        </ListPanelFoot>
      </Show>
    </ListPanel>
  );
}

function SignInsHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Browser</TableHead>
        <TableHead scope="col" numeric from="md">
          Signed in
        </TableHead>
        <TableHead scope="col" numeric from="md">
          Last used
        </TableHead>
        <TableHead scope="col" numeric from="lg">
          Expires
        </TableHead>
        <TableHead scope="col">
          <span class="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function SignInItem(props: { readonly signIn: SignIn; readonly now: number }) {
  const end = useApiMutation(
    (_: undefined) => (client) =>
      client["sign-in"].revokeSignIn({ params: { id: props.signIn.id } }),
    async (_, queries) => readSignInsAgain(queries),
  );
  const words = () =>
    userAgentInWords(props.signIn.userAgent) ?? "An unknown browser";
  const created = () => millis(props.signIn.createdAt);
  const used = () => millis(props.signIn.lastUsedAt);
  const expires = () => millis(props.signIn.expiresAt);
  return (
    <TableRow>
      <TableCell class="w-full max-w-0">
        <span class="flex min-w-0 items-center gap-2">
          <TableLabel title={props.signIn.userAgent}>{words()}</TableLabel>
          <Show when={props.signIn.current}>
            <Badge>This browser</Badge>
          </Show>
        </span>
        <TableSecondary
          title={props.signIn.userAgent}
          class="hidden @2xl/panel:block"
        >
          {props.signIn.userAgent === ""
            ? "No user agent was sent"
            : props.signIn.userAgent}
        </TableSecondary>
        <TableSecondary class="@2xl/panel:hidden">
          Signed in {when(created(), props.now)} · used{" "}
          {ago(props.now - used())}
        </TableSecondary>
        <Show when={end.isError}>
          <FieldNote tone="danger">Not ended: {problemOf(end.error)}</FieldNote>
        </Show>
      </TableCell>
      <TableCell numeric from="md">
        {when(created(), props.now)}
      </TableCell>
      <TableCell numeric from="md">
        <span title={when(used(), props.now)}>{ago(props.now - used())}</span>
      </TableCell>
      <TableCell numeric from="lg">
        <span title={when(expires(), props.now)}>
          in {span(expires() - props.now)}
        </span>
      </TableCell>
      <TableCell numeric class="w-28 min-w-32">
        <Show
          when={!props.signIn.current}
          fallback={<Note>Sign out ends it</Note>}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={end.isPending}
            aria-label={`End the sign-in of ${words()}, last used ${ago(props.now - used())}`}
            onClick={() => end.mutate(undefined)}
          >
            {end.isPending ? "Ending…" : "End"}
          </Button>
        </Show>
      </TableCell>
    </TableRow>
  );
}

function SignInSkeleton() {
  return (
    <TableRow aria-hidden="true">
      <TableCell class="w-full max-w-0">
        <Skeleton class="h-3.5 w-36" />
        <Skeleton class="mt-2 w-3/5" />
      </TableCell>
      <TableCell numeric from="md">
        <Skeleton class="ml-auto w-20" />
      </TableCell>
      <TableCell numeric from="md">
        <Skeleton class="ml-auto w-14" />
      </TableCell>
      <TableCell numeric from="lg">
        <Skeleton class="ml-auto w-14" />
      </TableCell>
      <TableCell numeric class="w-28" />
    </TableRow>
  );
}
