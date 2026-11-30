import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import {
  Field,
  FieldGroup,
  FieldNone,
  Fields,
} from "@cota/ui/components/fields";
import { JsonView } from "@cota/ui/components/json-view";
import { Subheading } from "@cota/ui/components/page";
import { CodeBlock } from "@cota/ui/components/prose";
import { ToolItem, ToolList } from "@cota/ui/components/tool-list";
import { For, Match, Show, Switch } from "solid-js";
import { span } from "#shared/domain/quantities.ts";
import { useNow } from "#shared/now.tsx";
import { millis } from "#shared/words.ts";
import { Written } from "#shared/written.tsx";
import type { Inspected, RequestRecord } from "./queries.ts";
import { notInTheRecord, reported, toTheSecond } from "./words.ts";

/** The error type of a call whose step was still unfinished when its machine reported it (`docs/specs/request-reporter/spec.md`). */
const unfinished = "cota_reported_unfinished";

export function ErrorPanel(props: { readonly request: RequestRecord }) {
  const now = useNow();
  const sameAsMessage = () =>
    props.request.errorBody === "" ||
    props.request.errorBody === props.request.errorMessage;
  return (
    <div class="flex min-w-0 flex-col gap-7">
      <Fields>
        <FieldGroup level={2} title="What failed">
          <Field name="Error type">
            <Switch fallback={props.request.errorType}>
              <Match when={props.request.errorType === ""}>
                <FieldNone>none recorded</FieldNone>
              </Match>
              <Match when={props.request.errorType === unfinished}>
                {props.request.errorType}{" "}
                <FieldNone>
                  (the client's step was not finished when its machine reported
                  it, and is kept as it was then)
                </FieldNone>
              </Match>
            </Switch>
          </Field>
          <Field name="Upstream status">
            <Switch fallback={props.request.upstreamStatus}>
              <Match when={reported(props.request)}>
                <FieldNone>none: {notInTheRecord}</FieldNone>
              </Match>
              <Match when={props.request.upstreamStatus === 0}>
                <FieldNone>none: the provider never answered</FieldNone>
              </Match>
            </Switch>
          </Field>
          <Show when={props.request.refusalReset}>
            {(reset) => (
              <Field name="Login resets">
                {toTheSecond(millis(reset()))}{" "}
                <FieldNone>
                  {millis(reset()) > now()
                    ? `in ${span(millis(reset()) - now())}`
                    : "already passed"}
                </FieldNone>
              </Field>
            )}
          </Show>
          <Field name="Provider's request id">
            <Show
              when={props.request.providerRequestId !== ""}
              fallback={<FieldNone>none</FieldNone>}
            >
              {props.request.providerRequestId}
            </Show>
          </Field>
        </FieldGroup>
      </Fields>
      <section aria-labelledby="error-message" class="flex flex-col gap-2.5">
        <Subheading level={2} id="error-message">
          Message
        </Subheading>
        <Show
          when={props.request.errorMessage !== ""}
          fallback={<CodeBlock quiet>No message was recorded.</CodeBlock>}
        >
          <Written text={props.request.errorMessage} />
        </Show>
      </section>
      <Show when={!sameAsMessage()}>
        <section aria-labelledby="error-body" class="flex flex-col gap-2.5">
          <Subheading level={2} id="error-body">
            The body the provider answered with
          </Subheading>
          <Written text={props.request.errorBody} />
        </section>
      </Show>
    </div>
  );
}

export function ToolsPanel(props: { readonly answer: Inspected }) {
  return (
    <Switch
      fallback={
        <ToolList aria-label="Tools offered">
          <For each={props.answer.tools ?? []}>
            {(tool) => (
              <ToolItem
                name={tool.name ?? "a tool without a name"}
                description={tool.description}
              />
            )}
          </For>
        </ToolList>
      }
    >
      <Match when={reported(props.answer.request)}>
        <Empty>
          <EmptyTitle>The client's record has no tool definitions.</EmptyTitle>
          <EmptyDescription>
            A record keeps the tools the model called, with their results, in
            Input and Output; it does not keep the definitions the model was
            given.
          </EmptyDescription>
        </Empty>
      </Match>
      <Match
        when={props.answer.tools === null || props.answer.tools.length === 0}
      >
        <Empty>
          <EmptyTitle>No tools were offered.</EmptyTitle>
          <EmptyDescription>
            {props.answer.params === null
              ? "The request carried no conversation, so it offered the model nothing to call."
              : "The request gave the model no tool definitions. Tools a client sends inside its input show in Input."}
          </EmptyDescription>
        </Empty>
      </Match>
    </Switch>
  );
}

export function ParamsPanel(props: { readonly answer: Inspected }) {
  return (
    <Switch>
      <Match when={reported(props.answer.request)}>
        <Empty>
          <EmptyTitle>The client's record has no params.</EmptyTitle>
          <EmptyDescription>
            A record keeps a conversation's steps, not the settings the client
            sent beside them.
          </EmptyDescription>
        </Empty>
      </Match>
      <Match when={props.answer.params === null}>
        <Empty>
          <EmptyTitle>There are no params.</EmptyTitle>
          <EmptyDescription>
            Params are a body's settings beside its conversation, and this
            request carried no conversation.
          </EmptyDescription>
        </Empty>
      </Match>
      <Match when={props.answer.params}>
        {(params) => <JsonView value={params()} aria-label="Params" />}
      </Match>
    </Switch>
  );
}
