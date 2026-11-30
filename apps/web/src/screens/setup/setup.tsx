import { Api } from "@cota/hub/api";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@cota/ui/components/alert";
import { Button } from "@cota/ui/components/button";
import { Card } from "@cota/ui/components/card";
import { FieldNote } from "@cota/ui/components/field-note";
import { FieldRule } from "@cota/ui/components/field-rule";
import {
  Guide,
  GuideLead,
  GuideTitle,
  GuideWords,
} from "@cota/ui/components/guide";
import {
  CircleAlert,
  Clock as ClockIcon,
  RotateCw,
} from "@cota/ui/components/icons";
import { Input } from "@cota/ui/components/input";
import { Label } from "@cota/ui/components/label";
import {
  LogLine,
  LogLineMark,
  LogLinePrefix,
} from "@cota/ui/components/log-line";
import { Note } from "@cota/ui/components/note";
import { Step, Steps } from "@cota/ui/components/steps";
import { Navigate, useNavigate } from "@tanstack/solid-router";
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
import { longest, newPasswordOf } from "#shared/domain/new-password.ts";
import { span } from "#shared/domain/quantities.ts";
import { codeLength, setupCodeOf } from "#shared/domain/setup-code.ts";
import { passwordRule } from "#shared/password-rule.ts";
import { pausedUntil, untilText, useNowWhile } from "#shared/paused.ts";
import { useQueryClient } from "#shared/query.tsx";
import { askWaysInAgain, readMeAgain, useWaysIn } from "#shared/sign-in.ts";
import { counted } from "#shared/words.ts";

type Outcome =
  | { readonly _tag: "SetUp" }
  | { readonly _tag: "WrongSetupCode"; readonly code: string }
  | { readonly _tag: "Paused"; readonly until: number }
  | { readonly _tag: "AlreadySetUp" }
  | { readonly _tag: "Refused"; readonly title: string };

const decodeSetUp = HttpApiClient.decodeResponse(Api, {
  group: "sign-in",
  endpoint: "setUp",
});

const setUp =
  ({ code, password }: { readonly code: string; readonly password: string }) =>
  (client: Client): Effect.Effect<Outcome, unknown> =>
    Effect.gen(function* () {
      const response = yield* client["sign-in"].setUp({
        payload: { code, password },
        responseMode: "response-only",
      });
      return yield* decodeSetUp(response).pipe(
        Effect.as<Outcome>({ _tag: "SetUp" }),
        Effect.catchTag("WrongSetupCode", () =>
          Effect.succeed<Outcome>({ _tag: "WrongSetupCode", code }),
        ),
        Effect.catchTag("AlreadySetUp", () =>
          Effect.succeed<Outcome>({ _tag: "AlreadySetUp" }),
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

const whereTheLogIs =
  "The terminal that runs the hub shows its log, or its container's log does.";

function Words(props: {
  readonly code: "done" | "current" | "refused";
  readonly password: "done" | "current" | "ahead";
}) {
  return (
    <GuideWords>
      <GuideTitle>Set up this hub</GuideTitle>
      <GuideLead>
        This hub has no owner yet. Prove it is yours with the setup code it
        printed, and choose the owner password.
      </GuideLead>
      <Steps>
        <Step
          number={1}
          state={props.code}
          title="Find the setup code in the hub's log"
        >
          <LogLine refused={props.code === "refused"} caption={whereTheLogIs}>
            <LogLinePrefix>[09:14:02.318] INFO (#1):</LogLinePrefix> this hub is
            not set up: open its dashboard, give it the setup code{" "}
            <LogLineMark>XXXX-XXXX-XXXX</LogLineMark> and choose the owner
            password
          </LogLine>
        </Step>
        <Step
          number={2}
          state={props.password}
          title="Choose the owner password"
        >
          <Note>12 characters or more. It signs you in on any browser.</Note>
        </Step>
        <Step
          number={3}
          state="ahead"
          title="You are signed in on this browser for 30 days"
        />
      </Steps>
    </GuideWords>
  );
}

function Unanswered(props: {
  readonly retrying: boolean;
  readonly onRetry: () => void;
}) {
  return (
    <Alert variant="danger">
      <CircleAlert />
      <AlertTitle>The hub did not answer.</AlertTitle>
      <AlertDescription>
        Check that it is running and reachable from this browser, then try
        again.
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={props.retrying}
          onClick={() => props.onRetry()}
        >
          <RotateCw data-icon="inline-start" /> Try again
        </Button>
      </AlertAction>
    </Alert>
  );
}

function SetupForm() {
  const navigate = useNavigate();
  const queries = useQueryClient();
  let codeField: HTMLInputElement | undefined;
  const [typed, setTyped] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [tried, setTried] = createSignal(false);
  const code = createMemo(() => setupCodeOf(typed()));
  const chosen = createMemo(() => newPasswordOf(password()));
  const send = useApiMutation(setUp, async (outcome, queries) => {
    if (outcome._tag !== "SetUp") return;
    await readMeAgain(queries);
    await navigate({ to: "/" });
  });
  const toSignIn = async () => {
    await askWaysInAgain(queries);
    await navigate({ to: "/sign-in", replace: true });
  };
  const until = () => {
    const outcome = send.data;
    return outcome?._tag === "Paused" ? outcome.until : undefined;
  };
  const now = useNowWhile(() => until() !== undefined);
  const paused = () => {
    const end = until();
    return end !== undefined && end > now();
  };
  const refusedCode = () => {
    const outcome = send.data;
    return outcome?._tag === "WrongSetupCode" && outcome.code === code().code;
  };
  const codeProblem = () =>
    refusedCode()
      ? "That is not this hub's setup code. It is in the hub's log, printed when it started; a restart makes a new one."
      : tried() && !code().complete
        ? `A setup code has ${codeLength} characters; this one has ${counted(code().code.length)}, so it was not sent.`
        : null;
  const refused = () => {
    const outcome = send.data;
    return outcome?._tag === "Refused" ? outcome : undefined;
  };

  onSettled(() => codeField?.focus());

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (!code().complete || !chosen().fits || send.isPending || paused()) {
      return;
    }
    send.mutate(
      { code: code().code, password: password() },
      {
        onSuccess: (settled) => {
          if (settled._tag !== "WrongSetupCode") return;
          codeField?.focus();
          codeField?.select();
        },
      },
    );
  };

  return (
    <>
      <Words
        code={refusedCode() ? "refused" : code().complete ? "done" : "current"}
        password={
          chosen().fits ? "done" : code().complete ? "current" : "ahead"
        }
      />
      <Card>
        <form
          class="flex flex-col gap-4"
          aria-label="Set up this hub"
          onSubmit={submit}
        >
          <div class="flex flex-col gap-1.5">
            <Label for="setup-code">Setup code</Label>
            <Input
              ref={(element) => {
                codeField = element;
              }}
              id="setup-code"
              name="code"
              code
              placeholder="XXXX-XXXX-XXXX"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              required
              value={code().written}
              onInput={(event) => {
                const field = event.currentTarget;
                const written = setupCodeOf(field.value).written;
                if (field.value !== written) field.value = written;
                setTyped(written);
              }}
              aria-invalid={codeProblem() === null ? "false" : "true"}
              aria-describedby={
                codeProblem() === null ? undefined : "setup-code-problem"
              }
            />
            <Show when={codeProblem()}>
              {(problem) => (
                <FieldNote id="setup-code-problem" tone="danger">
                  {problem()}
                </FieldNote>
              )}
            </Show>
          </div>
          <div class="flex flex-col gap-1.5">
            <Label for="owner-password">Owner password</Label>
            <Input
              id="owner-password"
              name="password"
              type="password"
              autocomplete="new-password"
              required
              value={password()}
              onInput={(event) => setPassword(event.currentTarget.value)}
              aria-invalid={tried() && !chosen().fits ? "true" : "false"}
              aria-describedby="owner-password-rule"
            />
            <FieldRule
              id="owner-password-rule"
              met={chosen().fits}
              refused={tried() || chosen().length > longest}
            >
              {passwordRule(chosen(), tried())}
            </FieldRule>
          </div>
          <Switch>
            <Match when={send.isError}>
              <Alert variant="danger">
                <CircleAlert />
                <AlertTitle>The hub did not answer.</AlertTitle>
                <AlertDescription>
                  Check that it is running and reachable from this browser, then
                  set it up again.
                </AlertDescription>
              </Alert>
            </Match>
            <Match when={paused()}>
              <Alert>
                <ClockIcon />
                <AlertTitle>
                  Setting up is paused until {untilText(until() ?? now())}.
                </AlertTitle>
                <AlertDescription>
                  Too many wrong setup codes were given in the last 10 minutes.
                </AlertDescription>
              </Alert>
            </Match>
            <Match when={send.data?._tag === "AlreadySetUp"}>
              <Alert>
                <CircleAlert />
                <AlertTitle>This hub is set up already.</AlertTitle>
                <AlertDescription>
                  Its owner password was chosen meanwhile, from another browser.
                </AlertDescription>
                <AlertAction>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={toSignIn}
                  >
                    Sign in
                  </Button>
                </AlertAction>
              </Alert>
            </Match>
            <Match when={refused()}>
              {(outcome) => (
                <Alert variant="danger">
                  <CircleAlert />
                  <AlertTitle>The hub could not be set up.</AlertTitle>
                  <AlertDescription>
                    {outcome().title} Set it up again; if it keeps failing, the
                    hub's log says why.
                  </AlertDescription>
                </Alert>
              )}
            </Match>
          </Switch>
          <Button type="submit" disabled={send.isPending || paused()}>
            {send.isPending
              ? "Setting up…"
              : paused()
                ? `Set up again in ${span((until() ?? now()) - now())}`
                : "Set up the hub"}
          </Button>
        </form>
      </Card>
    </>
  );
}

/** The first screen of a hub that is not set up: the steps on the left, the setup code and the owner password on the right. */
export function Setup() {
  const ways = useWaysIn();
  return (
    <Switch>
      <Match when={ways.data === undefined && ways.isError}>
        <Guide>
          <Words code="current" password="ahead" />
          <Card>
            <Unanswered
              retrying={ways.isFetching}
              onRetry={() => ways.refetch()}
            />
          </Card>
        </Guide>
      </Match>
      <Match when={ways.data?.setUp === true}>
        <Navigate to="/sign-in" replace />
      </Match>
      <Match when={ways.data !== undefined}>
        <Guide>
          <SetupForm />
        </Guide>
      </Match>
    </Switch>
  );
}
