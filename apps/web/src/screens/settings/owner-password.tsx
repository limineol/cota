import { Api } from "@cota/hub/api";
import { Button } from "@cota/ui/components/button";
import { Confirm } from "@cota/ui/components/confirm";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { FieldNote } from "@cota/ui/components/field-note";
import { FieldRule } from "@cota/ui/components/field-rule";
import { Input } from "@cota/ui/components/input";
import { Label } from "@cota/ui/components/label";
import {
  ListPanel,
  ListPanelBody,
  ListPanelHead,
  ListPanelInset,
} from "@cota/ui/components/list-panel";
import { Note } from "@cota/ui/components/note";
import { Subheading } from "@cota/ui/components/page";
import { Skeleton } from "@cota/ui/components/skeleton";
import type { JSX } from "@solidjs/web";
import { Effect } from "effect";
import { HttpApiClient } from "effect/http-api";
import { createSignal, createUniqueId, Match, Show, Switch } from "solid-js";
import { type Client, useApiMutation } from "#shared/api.ts";
import { longest, newPasswordOf } from "#shared/domain/new-password.ts";
import { removalsOf } from "#shared/domain/ways-in.ts";
import { passwordRule } from "#shared/password-rule.ts";
import { pausedUntil, untilText } from "#shared/paused.ts";
import { problemOf } from "#shared/problem.tsx";
import { millis, when } from "#shared/words.ts";
import {
  readSignInsAgain,
  readWaysInAgain,
  useKeptPasskeys,
  useOwnerPassword,
} from "./queries.ts";

type Changed =
  | { readonly _tag: "Changed" }
  | { readonly _tag: "WrongPassword" }
  | { readonly _tag: "Paused"; readonly until: number }
  | { readonly _tag: "InConfiguration" };

const decodeChange = HttpApiClient.decodeResponse(Api, {
  group: "sign-in",
  endpoint: "changeOwnerPassword",
});

const change =
  ({
    current,
    password,
  }: {
    readonly current: string | null;
    readonly password: string;
  }) =>
  (client: Client): Effect.Effect<Changed, unknown> =>
    Effect.gen(function* () {
      const response = yield* client["sign-in"].changeOwnerPassword({
        payload: current === null ? { password } : { current, password },
        responseMode: "response-only",
      });
      return yield* decodeChange(response).pipe(
        Effect.as<Changed>({ _tag: "Changed" }),
        Effect.catchTag("WrongPassword", () =>
          Effect.succeed<Changed>({ _tag: "WrongPassword" }),
        ),
        Effect.catchTag("PasswordInConfiguration", () =>
          Effect.succeed<Changed>({ _tag: "InConfiguration" }),
        ),
        Effect.catchTag("TooManyAttempts", () =>
          Effect.map(
            pausedUntil(response),
            (until): Changed => ({ _tag: "Paused", until }),
          ),
        ),
      );
    });

type Forgotten =
  | { readonly _tag: "Forgotten" }
  | { readonly _tag: "LastWayIn" };

const forget = (_: undefined) => (client: Client) =>
  client["sign-in"].forgetOwnerPassword().pipe(
    Effect.as<Forgotten>({ _tag: "Forgotten" }),
    Effect.catchTag("LastWayIn", () =>
      Effect.succeed<Forgotten>({ _tag: "LastWayIn" }),
    ),
  );

type Done = "changed" | "set" | "turned-off" | null;

/** Where the owner password is kept, and changing, setting or turning it off in place. */
export function OwnerPassword(props: { readonly owner: boolean }) {
  const title = createUniqueId();
  const kept = useOwnerPassword(() => props.owner);
  const passkeys = useKeptPasskeys(() => props.owner);
  const [editing, setEditing] = createSignal(false);
  const [asking, setAsking] = createSignal(false);
  const [done, setDone] = createSignal<Done>(null);
  const turnOff = useApiMutation(forget, async (outcome, queries) => {
    await readWaysInAgain(queries);
    if (outcome._tag === "Forgotten") setDone("turned-off");
  });

  const head = (children: JSX.Element) => (
    <ListPanel aria-labelledby={title}>
      <ListPanelHead alone class="min-h-13 items-center">
        {children}
      </ListPanelHead>
    </ListPanel>
  );

  const heading = () => (
    <Subheading level={2} id={title}>
      Owner password
    </Subheading>
  );

  const failed = () =>
    kept.isError ? kept : passkeys.isError ? passkeys : undefined;

  const read = () =>
    kept.data === undefined || passkeys.data === undefined
      ? undefined
      : { ...kept.data, passkeys: passkeys.data.passkeys.length };

  return (
    <Switch>
      <Match when={!props.owner}>
        <ListPanel aria-labelledby={title}>
          <ListPanelHead>{heading()}</ListPanelHead>
          <ListPanelBody>
            <Empty>
              <EmptyTitle>
                A reader key cannot see the owner password.
              </EmptyTitle>
              <EmptyDescription>
                The ways in are the owner's alone: sign in as the owner to
                change the password, turn it off or add a passkey.
              </EmptyDescription>
            </Empty>
          </ListPanelBody>
        </ListPanel>
      </Match>
      <Match when={failed()}>
        {(query) =>
          head(
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              {heading()}
              <FieldNote tone="danger" class="mt-0">
                The hub could not say where the password is kept:{" "}
                {problemOf(query().error)}
              </FieldNote>
              <Button
                variant="outline"
                size="sm"
                class="mt-2 self-start"
                onClick={() => query().refetch()}
              >
                Try again
              </Button>
            </div>,
          )
        }
      </Match>
      <Match when={read() === undefined}>
        {head(
          <div class="flex min-w-0 flex-1 flex-col gap-1.5" aria-busy="true">
            {heading()}
            <Skeleton class="w-64" />
          </div>,
        )}
      </Match>
      <Match when={read()}>
        {(it) => {
          const source = () => it().source;
          const removals = () => removalsOf(source(), it().passkeys);

          const where = () => {
            switch (source()) {
              case "configuration":
                return "Kept in the hub's configuration. It is changed in the configuration file, and it wins over one set here.";
              case "hub-store": {
                const setAt = it().setAt;
                return setAt === null
                  ? "Kept in this hub."
                  : `Kept in this hub, set ${when(millis(setAt), Date.now())}.`;
              }
              case "none":
                return "Off: the hub is signed in to with a passkey only.";
            }
          };

          const finished = () => {
            switch (done()) {
              case "changed":
                return "Changed. Every other sign-in was ended.";
              case "set":
                return "Set. Every other sign-in was ended.";
              case "turned-off":
                return "Turned off.";
              case null:
                return null;
            }
          };

          const open = (what: "edit" | "ask") => {
            setDone(null);
            turnOff.reset();
            setEditing(what === "edit");
            setAsking(what === "ask");
          };

          return (
            <ListPanel aria-labelledby={title}>
              <ListPanelHead alone={!editing()} class="min-h-13 items-center">
                <div class="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
                  {heading()}
                  <Note>{where()}</Note>
                  <Show
                    when={
                      removals().turnOff === "wants-a-passkey" && !editing()
                    }
                  >
                    <Note>
                      It can be turned off once a passkey is added: until then
                      it is the only way in.
                    </Note>
                  </Show>
                </div>
                <Switch>
                  <Match when={editing() || asking()}>{null}</Match>
                  <Match when={source() === "none"}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => open("edit")}
                    >
                      Set a password
                    </Button>
                  </Match>
                  <Match when={source() === "hub-store"}>
                    <span class="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => open("edit")}
                      >
                        Change
                      </Button>
                      <Show when={removals().turnOff === "offered"}>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => open("ask")}
                        >
                          Turn off
                        </Button>
                      </Show>
                    </span>
                  </Match>
                </Switch>
                <Show when={asking()}>
                  <Confirm
                    class="basis-full"
                    question="Turn the owner password off? The hub forgets it and is signed in to with a passkey only, on every browser. A password can be set here again."
                    confirm="Turn it off"
                    cancel="Keep it"
                    pending={turnOff.isPending}
                    onCancel={() => setAsking(false)}
                    onConfirm={() =>
                      turnOff.mutate(undefined, {
                        onSuccess: () => setAsking(false),
                        onError: () => setAsking(false),
                      })
                    }
                  />
                </Show>
                <Show when={turnOff.data?._tag === "LastWayIn"}>
                  <FieldNote tone="danger" class="basis-full">
                    Not turned off: the password is the last way in now, as a
                    passkey was removed from another browser. The ways in are
                    read again.
                  </FieldNote>
                </Show>
                <Show when={turnOff.isError}>
                  <FieldNote tone="danger" class="basis-full">
                    Not turned off: {problemOf(turnOff.error)}
                  </FieldNote>
                </Show>
                <Show when={finished()}>
                  {(words) => (
                    <FieldNote class="basis-full">{words()}</FieldNote>
                  )}
                </Show>
              </ListPanelHead>
              <Show when={editing()}>
                <ListPanelInset>
                  <PasswordForm
                    asksCurrent={source() === "hub-store"}
                    onCancel={() => setEditing(false)}
                    onDone={(changed) => {
                      setEditing(false);
                      setDone(changed ? "changed" : "set");
                    }}
                  />
                </ListPanelInset>
              </Show>
            </ListPanel>
          );
        }}
      </Match>
    </Switch>
  );
}

function PasswordForm(props: {
  readonly asksCurrent: boolean;
  readonly onCancel: () => void;
  readonly onDone: (changed: boolean) => void;
}) {
  const ids = createUniqueId();
  let currentField: HTMLInputElement | undefined;
  let newField: HTMLInputElement | undefined;
  let changing = false;
  const [current, setCurrent] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [tried, setTried] = createSignal(false);
  const chosen = () => newPasswordOf(password());
  const send = useApiMutation(change, async (outcome, queries) => {
    if (outcome._tag === "Changed") {
      await Promise.all([readWaysInAgain(queries), readSignInsAgain(queries)]);
      props.onDone(changing);
    }
    if (outcome._tag === "InConfiguration") await readWaysInAgain(queries);
  });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (!chosen().fits || send.isPending) return;
    changing = props.asksCurrent;
    const first = changing ? currentField : newField;
    send.mutate(
      { current: changing ? current() : null, password: password() },
      {
        onSuccess: (settled) => {
          if (settled._tag === "WrongPassword") {
            first?.focus();
            first?.select();
          }
        },
      },
    );
  };

  const currentProblem = () =>
    send.data?._tag === "WrongPassword"
      ? props.asksCurrent
        ? "That is not the current password."
        : "A password was set meanwhile, from another browser: it is changed with the current one."
      : null;

  const general = () => {
    if (send.isError) {
      return `Not saved: ${problemOf(send.error)}`;
    }
    const outcome = send.data;
    switch (outcome?._tag) {
      case "Paused":
        return `Changing the password is paused until ${untilText(outcome.until)}: too many wrong passwords were given in the last 10 minutes.`;
      case "InConfiguration":
        return "Not saved: the hub's configuration holds the owner password now, and it is changed there.";
      default:
        return null;
    }
  };

  return (
    <form
      class="flex max-w-md flex-col gap-4"
      aria-label={
        props.asksCurrent
          ? "Change the owner password"
          : "Set the owner password"
      }
      onSubmit={submit}
    >
      <Show when={props.asksCurrent}>
        <div class="flex flex-col gap-1.5">
          <Label for={`${ids}-current`}>Current password</Label>
          <Input
            ref={currentField}
            id={`${ids}-current`}
            type="password"
            autocomplete="current-password"
            required
            value={current()}
            onInput={(event) => setCurrent(event.currentTarget.value)}
            aria-invalid={currentProblem() !== null ? "true" : "false"}
            aria-describedby={
              currentProblem() === null ? undefined : `${ids}-current-problem`
            }
          />
          <Show when={currentProblem()}>
            {(problem) => (
              <FieldNote id={`${ids}-current-problem`} tone="danger">
                {problem()}
              </FieldNote>
            )}
          </Show>
        </div>
      </Show>
      <div class="flex flex-col gap-1.5">
        <Label for={`${ids}-new`}>
          {props.asksCurrent ? "New password" : "Owner password"}
        </Label>
        <Input
          ref={newField}
          id={`${ids}-new`}
          type="password"
          autocomplete="new-password"
          required
          value={password()}
          onInput={(event) => setPassword(event.currentTarget.value)}
          aria-invalid={tried() && !chosen().fits ? "true" : "false"}
          aria-describedby={`${ids}-rule`}
        />
        <FieldRule
          id={`${ids}-rule`}
          met={chosen().fits}
          refused={tried() || chosen().length > longest}
        >
          {passwordRule(chosen(), tried())}
        </FieldRule>
        <Show when={!props.asksCurrent && currentProblem() !== null}>
          <FieldNote tone="danger">{currentProblem()}</FieldNote>
        </Show>
      </div>
      <Show when={general()}>
        {(words) => <FieldNote tone="danger">{words()}</FieldNote>}
      </Show>
      <span class="flex items-center gap-1.5">
        <Button type="submit" size="sm" disabled={send.isPending}>
          {send.isPending
            ? "Saving…"
            : props.asksCurrent
              ? "Change the password"
              : "Set the password"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => props.onCancel()}
        >
          Cancel
        </Button>
      </span>
      <Note>
        {props.asksCurrent
          ? "Every other browser signed in is signed out once it is changed."
          : "Every other browser signed in is signed out once it is set."}
      </Note>
    </form>
  );
}
