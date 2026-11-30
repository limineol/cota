import { Api } from "@cota/hub/api";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@cota/ui/components/alert";
import { Button } from "@cota/ui/components/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@cota/ui/components/card";
import {
  CircleAlert,
  Clock as ClockIcon,
  KeyRound,
  RotateCw,
} from "@cota/ui/components/icons";
import { Input } from "@cota/ui/components/input";
import { Label } from "@cota/ui/components/label";
import { Mark } from "@cota/ui/components/mark";
import { Note } from "@cota/ui/components/note";
import { OrRule } from "@cota/ui/components/or-rule";
import type { JSX } from "@solidjs/web";
import { Navigate } from "@tanstack/solid-router";
import { Effect } from "effect";
import { HttpApiClient } from "effect/http-api";
import {
  createMemo,
  createSignal,
  Match,
  onSettled,
  Show,
  Switch,
} from "solid-js";
import { type Client, useApiMutation } from "#shared/api.ts";
import { span } from "#shared/domain/quantities.ts";
import { doorOf } from "#shared/domain/ways-in.ts";
import { type Passkeys, usePasskeys } from "#shared/passkeys.ts";
import { pausedUntil, untilText, useNowWhile } from "#shared/paused.ts";
import { askWaysInAgain, readMeAgain, useWaysIn } from "#shared/sign-in.ts";

type Outcome =
  | { readonly _tag: "SignedIn" }
  | { readonly _tag: "WrongPassword" }
  | { readonly _tag: "Paused"; readonly until: number }
  | { readonly _tag: "AskAgain" }
  | { readonly _tag: "Refused"; readonly title: string };

const decodeSignIn = HttpApiClient.decodeResponse(Api, {
  group: "sign-in",
  endpoint: "signIn",
});

const signIn =
  (password: string) =>
  (client: Client): Effect.Effect<Outcome, unknown> =>
    Effect.gen(function* () {
      const response = yield* client["sign-in"].signIn({
        payload: { password },
        responseMode: "response-only",
      });
      return yield* decodeSignIn(response).pipe(
        Effect.as<Outcome>({ _tag: "SignedIn" }),
        Effect.catchTag("WrongPassword", () =>
          Effect.succeed<Outcome>({ _tag: "WrongPassword" }),
        ),
        Effect.catchTag(["NotSetUp", "PasswordOff"], () =>
          Effect.succeed<Outcome>({ _tag: "AskAgain" }),
        ),
        Effect.catchTag("TooManyAttempts", () =>
          pausedUntil(response).pipe(
            Effect.map((until): Outcome => ({ _tag: "Paused", until })),
          ),
        ),
        Effect.catchTag(["CrossSite", "HubStoreProblem"], ({ title }) =>
          Effect.succeed<Outcome>({ _tag: "Refused", title }),
        ),
      );
    });

type PasskeyOutcome =
  | { readonly _tag: "SignedIn" }
  | { readonly _tag: "Cancelled" }
  | { readonly _tag: "NotAccepted" }
  | { readonly _tag: "NotHere" }
  | { readonly _tag: "AskAgain" }
  | { readonly _tag: "Failed"; readonly message: string }
  | { readonly _tag: "Refused"; readonly title: string };

const signInWithPasskey =
  (browser: Passkeys) =>
  (client: Client): Effect.Effect<PasskeyOutcome, unknown> =>
    Effect.gen(function* () {
      const options = yield* client["sign-in"].preparePasskeySignIn();
      const signed = yield* Effect.promise(() => browser.signIn(options));
      switch (signed._tag) {
        case "Answered":
          yield* client["sign-in"].signInWithPasskey({
            payload: signed.answer,
          });
          return { _tag: "SignedIn" } as const;
        case "Exists":
          return {
            _tag: "Failed",
            message: "The browser answered as if a passkey were being made.",
          } as const;
        default:
          return signed;
      }
    }).pipe(
      Effect.catchTag("NoPasskeys", () =>
        Effect.succeed<PasskeyOutcome>({ _tag: "AskAgain" }),
      ),
      Effect.catchTag("NotAPasskeyOrigin", () =>
        Effect.succeed<PasskeyOutcome>({ _tag: "NotHere" }),
      ),
      Effect.catchTag("PasskeyRefused", () =>
        Effect.succeed<PasskeyOutcome>({ _tag: "NotAccepted" }),
      ),
      Effect.catchTag(["CrossSite", "HubStoreProblem"], ({ title }) =>
        Effect.succeed<PasskeyOutcome>({ _tag: "Refused", title }),
      ),
    );

const elsewhere =
  "a browser offers passkeys only over https at a host name, or on localhost";

function Unanswered(props: { readonly action: string }) {
  return (
    <>
      <AlertTitle>The hub did not answer.</AlertTitle>
      <AlertDescription>
        Check that it is running and reachable from this browser, then{" "}
        {props.action}.
      </AlertDescription>
    </>
  );
}

type Problem =
  | Exclude<Outcome, { _tag: "SignedIn" | "AskAgain" }>
  | "unanswered";

const problemOf = (outcome: Problem) => {
  if (outcome === "unanswered") {
    return (
      <Alert id="sign-in-problem" variant="danger">
        <CircleAlert />
        <Unanswered action="sign in again" />
      </Alert>
    );
  }
  switch (outcome._tag) {
    case "WrongPassword":
      return (
        <Alert id="sign-in-problem" variant="danger">
          <CircleAlert />
          <AlertTitle>That is not the owner password.</AlertTitle>
          <AlertDescription>Check it and sign in again.</AlertDescription>
        </Alert>
      );
    case "Paused":
      return (
        <Alert id="sign-in-problem">
          <ClockIcon />
          <AlertTitle>
            Signing in is paused until {untilText(outcome.until)}.
          </AlertTitle>
          <AlertDescription>
            Too many wrong passwords were given in the last 10 minutes. Sign in
            with the owner password once the pause ends.
          </AlertDescription>
        </Alert>
      );
    case "Refused":
      return (
        <Alert id="sign-in-problem" variant="danger">
          <CircleAlert />
          <AlertTitle>The hub could not sign in the owner.</AlertTitle>
          <AlertDescription>
            {outcome.title} Sign in again; if it keeps failing, the hub's log
            says why.
          </AlertDescription>
        </Alert>
      );
  }
};

function PasswordForm() {
  let field: HTMLInputElement | undefined;
  const [password, setPassword] = createSignal("");
  const attempt = useApiMutation(signIn, async (outcome, queries) => {
    if (outcome._tag === "SignedIn") await readMeAgain(queries);
    if (outcome._tag === "AskAgain") await askWaysInAgain(queries);
  });
  const outcome = () => (attempt.isError ? "unanswered" : attempt.data);
  const until = () => {
    const settled = outcome();
    return settled !== undefined &&
      settled !== "unanswered" &&
      settled._tag === "Paused"
      ? settled.until
      : undefined;
  };
  const now = useNowWhile(() => until() !== undefined);
  const paused = () => {
    const end = until();
    return end !== undefined && end > now();
  };
  const problem = createMemo((): Problem | undefined => {
    const settled = outcome();
    return settled === undefined ||
      (until() !== undefined && !paused()) ||
      (settled !== "unanswered" &&
        (settled._tag === "SignedIn" || settled._tag === "AskAgain"))
      ? undefined
      : settled;
  });
  const wrong = () => {
    const shown = problem();
    return (
      shown !== undefined &&
      shown !== "unanswered" &&
      shown._tag === "WrongPassword"
    );
  };

  onSettled(() => field?.focus());

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (attempt.isPending || paused()) return;
    const refocus = () => {
      field?.focus();
      field?.select();
    };
    attempt.mutate(password(), {
      onSuccess: (settled) => {
        if (settled._tag !== "SignedIn") refocus();
      },
      onError: refocus,
    });
  };

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <div class="flex flex-col gap-1.5">
        <Label for="owner-password">Owner password</Label>
        <Input
          ref={(element) => {
            field = element;
          }}
          id="owner-password"
          name="password"
          type="password"
          autocomplete="current-password"
          required
          maxlength={1024}
          value={password()}
          onInput={(event) => setPassword(event.currentTarget.value)}
          aria-invalid={wrong() ? "true" : "false"}
          aria-describedby={
            problem() === undefined ? undefined : "sign-in-problem"
          }
        />
      </div>
      <Show when={problem()} keyed>
        {(shown) => problemOf(shown)}
      </Show>
      <Button type="submit" disabled={attempt.isPending || paused()}>
        {attempt.isPending
          ? "Signing in…"
          : paused()
            ? `Sign in again in ${span((until() ?? now()) - now())}`
            : "Sign in"}
      </Button>
    </form>
  );
}

function TryAgain(props: { readonly onClick: () => void }) {
  return (
    <AlertAction>
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => props.onClick()}
      >
        <RotateCw data-icon="inline-start" /> Try again
      </Button>
    </AlertAction>
  );
}

function PasskeySignIn(props: {
  readonly primary: boolean;
  readonly password: boolean;
}) {
  const browser = usePasskeys();
  const attempt = useApiMutation(
    (_: undefined) => signInWithPasskey(browser),
    async (outcome, queries) => {
      if (outcome._tag === "SignedIn") await readMeAgain(queries);
      if (outcome._tag === "AskAgain") await askWaysInAgain(queries);
    },
  );
  const settled = () => (attempt.isError ? undefined : attempt.data);
  const failed = () => {
    const outcome = settled();
    return outcome?._tag === "Failed" ? outcome : undefined;
  };
  const refused = () => {
    const outcome = settled();
    return outcome?._tag === "Refused" ? outcome : undefined;
  };
  const again = () => attempt.mutate(undefined);

  return (
    <Switch
      fallback={
        <div class="flex flex-col gap-2">
          <Button
            type="button"
            variant={props.primary ? "default" : "outline"}
            disabled={attempt.isPending || settled()?._tag === "SignedIn"}
            onClick={again}
          >
            <KeyRound data-icon="inline-start" />
            {attempt.isPending
              ? "Waiting for the browser…"
              : "Sign in with a passkey"}
          </Button>
          <Show when={settled()?._tag === "Cancelled"}>
            <Note role="status">
              No passkey was given: the browser's prompt was closed.
            </Note>
          </Show>
        </div>
      }
    >
      <Match when={attempt.isError}>
        <Alert variant="danger">
          <CircleAlert />
          <Unanswered action="try again" />
          <TryAgain onClick={again} />
        </Alert>
      </Match>
      <Match when={settled()?._tag === "NotAccepted"}>
        <Alert variant="danger">
          <CircleAlert />
          <AlertTitle>The passkey was not accepted.</AlertTitle>
          <AlertDescription>
            {props.password
              ? "Try it again, or sign in with the owner password."
              : "Try it again with a passkey made for this hub at this address."}
          </AlertDescription>
          <TryAgain onClick={again} />
        </Alert>
      </Match>
      <Match when={failed()}>
        {(outcome) => (
          <Alert variant="danger">
            <CircleAlert />
            <AlertTitle>The browser did not sign in with a passkey.</AlertTitle>
            <AlertDescription>{outcome().message}</AlertDescription>
            <TryAgain onClick={again} />
          </Alert>
        )}
      </Match>
      <Match when={refused()}>
        {(outcome) => (
          <Alert variant="danger">
            <CircleAlert />
            <AlertTitle>The hub could not sign in the owner.</AlertTitle>
            <AlertDescription>
              {outcome().title} Try again; if it keeps failing, the hub's log
              says why.
            </AlertDescription>
            <TryAgain onClick={again} />
          </Alert>
        )}
      </Match>
      <Match when={settled()?._tag === "NotHere"}>
        <Note>
          This address cannot have a passkey: {elsewhere}, and this page is at{" "}
          {browser.address}.
        </Note>
      </Match>
    </Switch>
  );
}

function Door(props: { readonly children: JSX.Element }) {
  return (
    <main class="grid min-h-dvh place-items-center p-4">
      <Card class="w-full max-w-sm">
        <div class="flex items-center gap-3">
          <Mark size="lg" />
          <CardHeader>
            <CardTitle render={(heading) => <h1 {...heading} />}>
              Cota
            </CardTitle>
            <CardDescription>
              Sign in to read this hub's pools, quota windows and request log.
            </CardDescription>
          </CardHeader>
        </div>
        {props.children}
      </Card>
    </main>
  );
}

/**
 * The sign-in screen, shown in place of every screen while nobody is signed
 * in: it asks the hub how the owner signs in, and offers only the ways that
 * work in this browser at this address.
 */
export function SignIn() {
  const ways = useWaysIn();
  const browser = usePasskeys();
  const door = () =>
    ways.data === undefined ? undefined : doorOf(ways.data, browser.offered);
  const open = () => {
    const shown = door();
    return shown?._tag === "Open" ? shown : undefined;
  };
  return (
    <Switch>
      <Match when={ways.data === undefined && ways.isError}>
        <Door>
          <Alert variant="danger">
            <CircleAlert />
            <Unanswered action="try again" />
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                disabled={ways.isFetching}
                onClick={() => ways.refetch()}
              >
                <RotateCw data-icon="inline-start" /> Try again
              </Button>
            </AlertAction>
          </Alert>
        </Door>
      </Match>
      <Match when={door()?._tag === "SetUp"}>
        <Navigate to="/setup" replace />
      </Match>
      <Match when={open()}>
        {(shown) => (
          <Door>
            <Show when={shown().password}>
              <PasswordForm />
            </Show>
            <Show when={shown().password && shown().passkey}>
              <OrRule />
            </Show>
            <Show when={shown().passkey}>
              <PasskeySignIn
                primary={!shown().password}
                password={shown().password}
              />
            </Show>
            <Show when={shown().passkeyElsewhere}>
              <Alert>
                <KeyRound />
                <AlertTitle>
                  This hub is signed in to with a passkey only.
                </AlertTitle>
                <AlertDescription>
                  This browser cannot use one here: {elsewhere}, and this page
                  is at {browser.address}. Open the dashboard at the address the
                  passkey was made at.
                </AlertDescription>
              </Alert>
            </Show>
          </Door>
        )}
      </Match>
    </Switch>
  );
}
