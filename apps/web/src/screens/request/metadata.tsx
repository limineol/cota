import {
  Field,
  FieldGroup,
  FieldNone,
  Fields,
} from "@cota/ui/components/fields";
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import { useNameOf } from "#shared/names.tsx";
import { counted, millis, plural } from "#shared/words.ts";
import type { RequestRecord } from "./queries.ts";
import { notInTheRecord, reported, toTheSecond } from "./words.ts";

const none = () => <FieldNone>none</FieldNone>;

const absent = () => <FieldNone>{notInTheRecord}</FieldNone>;

const orNone = (value: string): JSX.Element => (value === "" ? none() : value);

function Named(props: { readonly value: string; readonly name: string }) {
  return (
    <Show when={props.value !== ""} fallback={none()}>
      <Show when={props.name !== props.value} fallback={props.value}>
        {props.value} <FieldNone>({props.name})</FieldNone>
      </Show>
    </Show>
  );
}

function Headers(props: {
  readonly title: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly empty: string;
}) {
  const entries = () =>
    Object.entries(props.headers).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
  return (
    <FieldGroup level={2} title={props.title}>
      <For each={entries()} fallback={<Field name={props.empty}>{null}</Field>}>
        {([name, value]) => <Field name={name}>{value}</Field>}
      </For>
    </FieldGroup>
  );
}

const bytes = (n: number) => plural(n, "byte");

export function MetadataPanel(props: { readonly request: RequestRecord }) {
  const nameOf = useNameOf();
  const fromARecord = () => reported(props.request);
  /** A field only a hub in the path can know: for a reported request, why it is absent. */
  const seen = (value: JSX.Element): JSX.Element =>
    fromARecord() ? absent() : value;
  return (
    <Fields>
      <FieldGroup level={2} title="Where it went">
        <Field name="Pool">
          <Named
            value={props.request.pool}
            name={nameOf("pool", props.request.pool)}
          />
        </Field>
        <Field name="Diverted from">
          {props.request.divertedFrom === null ? (
            <FieldNone>not diverted</FieldNone>
          ) : (
            <Named
              value={props.request.divertedFrom}
              name={nameOf("pool", props.request.divertedFrom)}
            />
          )}
        </Field>
        <Field name="Provider">{orNone(props.request.provider)}</Field>
        <Field name="Protocol">{props.request.protocol}</Field>
        <Field name="Operation">{props.request.operation}</Field>
        <Field name="Model asked for">{orNone(props.request.model)}</Field>
        <Field name="Model that answered">
          {props.request.servedModel === "" ? (
            <FieldNone>not reported, or the one asked for</FieldNone>
          ) : (
            props.request.servedModel
          )}
        </Field>
        <Field name="Service tier">
          {seen(orNone(props.request.serviceTier))}
        </Field>
        <Field name="Streamed">
          {seen(props.request.stream ? "yes" : "no")}
        </Field>
        <Field name="Stop reason">{orNone(props.request.stopReason)}</Field>
        <Field name="Provider's request id">
          {orNone(props.request.providerRequestId)}
        </Field>
        <Field name="Login fingerprint">
          {seen(
            props.request.loginFingerprint === null ||
              props.request.loginFingerprint === "" ? (
              <FieldNone>none: a keyed pool, or no login sent</FieldNone>
            ) : (
              props.request.loginFingerprint
            ),
          )}
        </Field>
      </FieldGroup>
      <FieldGroup level={2} title="Who sent it">
        <Field name="Client">
          <Named
            value={props.request.client}
            name={nameOf("client", props.request.client)}
          />
        </Field>
        <Field name="Client version">
          {orNone(props.request.clientVersion)}
        </Field>
        <Field name="User agent">{seen(orNone(props.request.userAgent))}</Field>
        {fromARecord() ? (
          <Field name="Reported by">
            {props.request.hubKey === "" ? "the owner" : props.request.hubKey}
          </Field>
        ) : (
          <Field name="Hub key">{orNone(props.request.hubKey)}</Field>
        )}
        <Field name="Session">{props.request.session}</Field>
        <Field name="Session id read from">
          {fromARecord() ? (
            "the client's record"
          ) : props.request.sessionSource === "" ? (
            <FieldNone>nowhere: the hub made the key</FieldNone>
          ) : (
            props.request.sessionSource
          )}
        </Field>
      </FieldGroup>
      <FieldGroup level={2} title="Tags">
        <Field name="Machine">
          <Named
            value={props.request.machine}
            name={nameOf("machine", props.request.machine)}
          />
        </Field>
        <Field name="Project">
          <Named
            value={props.request.project}
            name={nameOf("project", props.request.project)}
          />
        </Field>
        <Field name="Client">
          <Named
            value={props.request.client}
            name={nameOf("client", props.request.client)}
          />
        </Field>
      </FieldGroup>
      <FieldGroup level={2} title="Timing and size">
        <Field name="Started">
          {toTheSecond(millis(props.request.startedAt))}
        </Field>
        <Field name="First byte after">
          {seen(
            props.request.firstByteMs === null ? (
              <FieldNone>none came</FieldNone>
            ) : (
              `${counted(props.request.firstByteMs)} ms`
            ),
          )}
        </Field>
        <Field name="Duration">{counted(props.request.durationMs)} ms</Field>
        <Field name="Request body">
          {seen(bytes(props.request.requestBytes))}
        </Field>
        <Field name="Response body">
          {seen(bytes(props.request.responseBytes))}
        </Field>
        <Field name="Response read to the end">
          {seen(
            props.request.readingComplete ? (
              "yes"
            ) : (
              <FieldNone>no: usage and output may be short</FieldNone>
            ),
          )}
        </Field>
      </FieldGroup>
      <Headers
        title="Quota headers"
        headers={props.request.rateLimits}
        empty={
          fromARecord()
            ? "None: the client's record has no headers"
            : "None came with the answer"
        }
      />
      <Headers
        title="Client headers kept"
        headers={props.request.clientHeaders}
        empty={
          fromARecord()
            ? "None: the client's record has no headers"
            : "None on the protocol's list"
        }
      />
    </Fields>
  );
}
