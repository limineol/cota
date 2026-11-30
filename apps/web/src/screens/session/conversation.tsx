import { Button } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { Note } from "@cota/ui/components/note";
import {
  Segment,
  SegmentHead,
  SegmentMeta,
  SegmentShow,
  SegmentTitle,
} from "@cota/ui/components/segment";
import { TranscriptSkeleton } from "@cota/ui/components/transcript";
import type { JSX } from "@solidjs/web";
import { createSignal, For, Match, Show, Switch } from "solid-js";
import { tokens } from "#shared/domain/quantities.ts";
import { Problem } from "#shared/problem.tsx";
import { ReportedMark } from "#shared/reported.tsx";
import {
  type Entry,
  type Expansion,
  type Hideable,
  TranscriptView,
} from "#shared/transcript/transcript.tsx";
import { counted, millis, plural, stretch } from "#shared/words.ts";
import {
  type SessionAnswer,
  type Segment as Stretch,
  useRequest,
} from "./queries.ts";

const nextBegan: Record<Stretch["startedBy"], string> = {
  start: "",
  size: "the next began when the prompt fell below half its size",
  compaction: "the next began when the client compacted the conversation",
};

function SegmentHeading(props: {
  readonly segment: Stretch;
  readonly of: number;
  readonly next: Stretch | undefined;
  readonly now: number;
  readonly children?: JSX.Element;
}) {
  const facts = () =>
    [
      stretch(
        millis(props.segment.startedAt),
        millis(props.segment.endedAt),
        props.now,
      ),
      plural(props.segment.requests, "main request"),
      props.segment.promptSize === null
        ? null
        : `its tip's prompt ${tokens(props.segment.promptSize)}`,
      props.next === undefined ? null : nextBegan[props.next.startedBy],
    ].filter((each) => each !== null && each !== "");
  return (
    <SegmentHead>
      <SegmentTitle>
        Segment {counted(props.segment.index + 1)} of {counted(props.of)}
      </SegmentTitle>
      <SegmentMeta>{facts().join(" · ")}</SegmentMeta>
      {props.children}
    </SegmentHead>
  );
}

function EarlierSegment(props: {
  readonly segment: Stretch;
  readonly of: number;
  readonly next: Stretch | undefined;
  readonly now: number;
  readonly hidden: ReadonlySet<Hideable>;
  readonly expansion: Expansion;
}) {
  const [shown, setShown] = createSignal(false);
  const tip = useRequest(
    () => props.segment.tip,
    () => shown(),
  );
  const entries = (): ReadonlyArray<Entry> =>
    tip.data === undefined
      ? []
      : [
          ...(tip.data.system ?? []),
          ...(tip.data.input ?? []),
          ...(tip.data.output ?? []),
        ];
  return (
    <Segment aria-label={`Segment ${props.segment.index + 1} of ${props.of}`}>
      <SegmentHeading
        segment={props.segment}
        of={props.of}
        next={props.next}
        now={props.now}
      >
        <Show when={shown()}>
          <Button variant="ghost" size="sm" onClick={() => setShown(false)}>
            Hide
          </Button>
        </Show>
      </SegmentHeading>
      <Switch
        fallback={
          <TranscriptView
            entries={entries()}
            request={props.segment.tip}
            cutCharacters={tip.data?.cutCharacters ?? 0}
            hidden={props.hidden}
            expansion={props.expansion}
          />
        }
      >
        <Match when={!shown()}>
          <SegmentShow onClick={() => setShown(true)}>
            Show this segment's transcript
            <span>read from its tip, the last request that answered</span>
          </SegmentShow>
        </Match>
        <Match when={tip.isError}>
          <Problem
            title="The hub could not read this segment's transcript."
            error={tip.error}
            onRetry={() => tip.refetch()}
          />
        </Match>
        <Match when={tip.data === undefined}>
          <div role="status" aria-label="The segment's transcript is loading">
            <TranscriptSkeleton />
          </div>
        </Match>
      </Switch>
    </Segment>
  );
}

export function Conversation(props: {
  readonly answer: SessionAnswer;
  readonly now: number;
  readonly hidden: ReadonlySet<Hideable>;
  readonly expansion: Expansion;
}) {
  const segments = () => props.answer.segments;
  const last = () => segments().at(-1);
  const lastLabel = () => {
    const segment = last();
    return segment === undefined
      ? "The conversation"
      : `Segment ${segment.index + 1} of ${segments().length}`;
  };
  const tip = () =>
    props.answer.requests.find(
      ({ id }) => id === props.answer.transcript?.request,
    );

  return (
    <Show
      when={props.answer.transcript}
      fallback={
        <section aria-label="Conversation" class="min-w-0">
          <Empty>
            <EmptyTitle>There is no stored conversation.</EmptyTitle>
            <EmptyDescription>
              A transcript is read from a session's main requests, and this
              session has none that carried a conversation: its requests were
              token counts, titles or side questions, or they failed before a
              conversation was stored.
            </EmptyDescription>
          </Empty>
        </section>
      }
    >
      {(transcript) => (
        <section aria-label="Conversation" class="flex min-w-0 flex-col gap-6">
          <Show when={tip()?.origin === "reported"}>
            <div class="flex items-baseline gap-2">
              <ReportedMark />
              <Note>
                The steps as the client recorded them. After a compaction the
                record still holds every step, so a segment's transcript shows
                them all, though the model was sent less.
              </Note>
            </div>
          </Show>
          <For each={segments().slice(0, -1)} keyed={(each) => each.index}>
            {(segment, index) => (
              <EarlierSegment
                segment={segment()}
                of={segments().length}
                next={segments()[index() + 1]}
                now={props.now}
                hidden={props.hidden}
                expansion={props.expansion}
              />
            )}
          </For>
          <Segment aria-label={lastLabel()}>
            <Show when={segments().length === 1 ? undefined : last()}>
              {(segment) => (
                <SegmentHeading
                  segment={segment()}
                  of={segments().length}
                  next={undefined}
                  now={props.now}
                />
              )}
            </Show>
            <TranscriptView
              entries={transcript().entries}
              request={transcript().request}
              cutCharacters={transcript().cutCharacters}
              hidden={props.hidden}
              expansion={props.expansion}
            />
          </Segment>
        </section>
      )}
    </Show>
  );
}
