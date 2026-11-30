import { Stat, StatLabel, StatNote, StatValue } from "@cota/ui/components/stat";
import { Match, Switch } from "solid-js";
import { tokens } from "#shared/domain/quantities.ts";
import { costText, dollarsOf, durationOf } from "#shared/words.ts";
import type { RequestRecord } from "./queries.ts";
import { notInTheRecord, reported as wasReported } from "./words.ts";

const unreported = "not reported";

function Status(props: { readonly request: RequestRecord }) {
  return (
    <Switch
      fallback={
        <>
          <StatValue
            tone={props.request.outcome === "error" ? "danger" : "default"}
          >
            {props.request.upstreamStatus}
          </StatValue>
          <StatNote>
            {props.request.stopReason === ""
              ? "the provider's HTTP status"
              : `stopped: ${props.request.stopReason}`}
          </StatNote>
        </>
      }
    >
      <Match when={wasReported(props.request)}>
        <StatValue>none</StatValue>
        <StatNote>
          {props.request.stopReason === ""
            ? notInTheRecord
            : `${notInTheRecord}; stopped: ${props.request.stopReason}`}
        </StatNote>
      </Match>
      <Match when={props.request.upstreamStatus === 0}>
        <StatValue>none</StatValue>
        <StatNote>the provider never answered</StatNote>
      </Match>
    </Switch>
  );
}

export function Figures(props: { readonly request: RequestRecord }) {
  const reported = () => props.request.usageReported;
  const noUsage = () =>
    wasReported(props.request)
      ? "the client's record had no usage"
      : "the provider gave no usage";
  const cacheWrites = () =>
    props.request.cacheWriteShortTokens + props.request.cacheWriteLongTokens;
  return (
    <section
      aria-label="Figures"
      class="mb-10 grid grid-cols-2 gap-2.5 @3xl:grid-cols-5 wide:gap-3"
    >
      <Stat variant="tile">
        <StatLabel>Duration</StatLabel>
        <StatValue>{durationOf(props.request.durationMs)}</StatValue>
        <StatNote>
          {wasReported(props.request)
            ? `as the client recorded it; first byte ${notInTheRecord}`
            : props.request.firstByteMs === null
              ? "no byte came back"
              : `first byte after ${durationOf(props.request.firstByteMs)}`}
        </StatNote>
      </Stat>
      <Stat variant="tile">
        <StatLabel>Prompt size</StatLabel>
        <StatValue>
          {props.request.promptSize === null
            ? unreported
            : tokens(props.request.promptSize)}
        </StatValue>
        <StatNote>
          {reported()
            ? `${tokens(props.request.inputTokens)} uncached, ${tokens(props.request.cacheReadTokens)} cache reads, ${tokens(cacheWrites())} cache writes`
            : noUsage()}
        </StatNote>
      </Stat>
      <Stat variant="tile">
        <StatLabel>Output tokens</StatLabel>
        <StatValue>
          {reported() ? tokens(props.request.outputTokens) : unreported}
        </StatValue>
        <StatNote>
          {reported()
            ? `${tokens(props.request.reasoningTokens)} of reasoning in it`
            : noUsage()}
        </StatNote>
      </Stat>
      <Stat variant="tile">
        <StatLabel>Cost</StatLabel>
        <StatValue>
          {props.request.costUsd === null
            ? "no price"
            : costText(dollarsOf(props.request.costUsd), 0)}
        </StatValue>
        <StatNote>
          {props.request.costUsd !== null
            ? `at list prices${props.request.serviceTier === "" ? "" : `, ${props.request.serviceTier} tier`}`
            : reported()
              ? "its model has no price in the price list"
              : "no usage to price"}
        </StatNote>
      </Stat>
      <Stat variant="tile" class="col-span-2 @3xl:col-span-1">
        <StatLabel>Upstream status</StatLabel>
        <Status request={props.request} />
      </Stat>
    </section>
  );
}
