import { Badge } from "@cota/ui/components/badge";
import { buttonVariants } from "@cota/ui/components/button";
import { ExternalLink } from "@cota/ui/components/icons";
import { Identifier } from "@cota/ui/components/identifier";
import { Note } from "@cota/ui/components/note";
import {
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import { Tag, Tags } from "@cota/ui/components/tag";
import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { For, Show } from "solid-js";
import { rememberedList } from "#shared/last-list.ts";
import { type Kind, useNameOf } from "#shared/names.tsx";
import { ReportedMark } from "#shared/reported.tsx";
import type { Dimension } from "#shared/sessions-search.ts";
import { counted, millis } from "#shared/words.ts";
import { bodyPath, bodyWords } from "./conversation.tsx";
import type { Inspected, RequestRecord } from "./queries.ts";
import {
  imported,
  outcomeText,
  reported,
  titleOf,
  toTheSecond,
} from "./words.ts";

const tagged: ReadonlyArray<{
  readonly key: "pool" | "project" | "client" | "machine" | "model";
  readonly dimension: Dimension & Kind;
  readonly label: string;
}> = [
  { key: "pool", dimension: "pool", label: "Pool" },
  { key: "project", dimension: "project", label: "Project" },
  { key: "client", dimension: "client", label: "Client" },
  { key: "machine", dimension: "machine", label: "Machine" },
  { key: "model", dimension: "model", label: "Model" },
];

const sentenceOf = (words: string) =>
  words.charAt(0).toUpperCase() + words.slice(1);

const roleWords = {
  main: "Main request",
  subagent: "Subagent request",
  title: "Title request",
  utility: "Utility request",
} as const;

const segmentBadge = (segment: number | null) =>
  segment === null ? null : <Badge>Segment {counted(segment + 1)}</Badge>;

function Sent(props: { readonly request: RequestRecord }) {
  const nameOf = useNameOf();
  const served = () =>
    props.request.servedModel !== "" &&
    props.request.servedModel !== props.request.model
      ? `Asked for ${props.request.model}, served by ${props.request.servedModel}; sent`
      : "Sent";
  const client = () =>
    [nameOf("client", props.request.client), props.request.clientVersion]
      .filter((each) => each !== "")
      .join(" ");
  return (
    <>
      {served()} by {client()} on {toTheSecond(millis(props.request.startedAt))}
    </>
  );
}

function Facts(props: {
  readonly request: RequestRecord;
  readonly followedBy: string | null;
}) {
  const nameOf = useNameOf();
  const any = () =>
    imported(props.request) ||
    reported(props.request) ||
    props.request.divertedFrom !== null ||
    props.request.follows !== null ||
    props.followedBy !== null;
  return (
    <Show when={any()}>
      <Note>
        <Show when={imported(props.request)}>
          <span>
            Imported from a Bifrost log: its conversation is as Bifrost logged
            it, not what the client sent.{" "}
          </span>
        </Show>
        <Show when={reported(props.request)}>
          <span>
            Reported by {nameOf("machine", props.request.machine)} from{" "}
            {nameOf("client", props.request.client)}'s own record: it is what
            the client wrote down, not what it sent. A record has no system
            prompt, no tool definitions, no upstream status, no time to first
            byte and no quota headers, and after a compaction it still shows
            every step, though the model was sent less.{" "}
          </span>
        </Show>
        <Show when={props.request.divertedFrom}>
          {(from) => (
            <span>
              Diverted from {nameOf("pool", from())} to{" "}
              {nameOf("pool", props.request.pool)}, whose login the provider had
              refused.
            </span>
          )}
        </Show>
        <Show when={props.request.follows}>
          {(follows) => (
            <span>
              {" "}
              It was sent again after{" "}
              <Link to="/requests/$id" params={{ id: follows() }}>
                the refused request
              </Link>
              .
            </span>
          )}
        </Show>
        <Show when={props.followedBy}>
          {(followedBy) => (
            <span>
              {" "}
              The provider refused it, and the hub sent it again as{" "}
              <Link to="/requests/$id" params={{ id: followedBy() }}>
                another request
              </Link>
              .
            </span>
          )}
        </Show>
      </Note>
    </Show>
  );
}

export function Header(props: {
  readonly answer: Inspected;
  readonly markOf: (pool: string) => JSX.Element;
}) {
  const nameOf = useNameOf();
  const request = () => props.answer.request;
  const { range } = rememberedList();
  const tags = () =>
    tagged.flatMap(({ key, dimension, label }) => {
      const value = request()[key];
      return value === "" ? [] : [{ dimension, label, value }];
    });
  return (
    <header class="mb-8 flex flex-col gap-3">
      <PageHeader class="mb-0">
        <div>
          <PageTitle>
            {titleOf(request(), (model) => nameOf("model", model))}
          </PageTitle>
          <PageDescription>
            <Sent request={request()} />
          </PageDescription>
        </div>
        <Show when={props.answer.params !== null}>
          <div class="flex flex-col items-start gap-1 wide:items-end">
            <a
              href={bodyPath(request().id)}
              target="_blank"
              rel="noreferrer"
              role="button"
              data-slot="button"
              class={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {sentenceOf(bodyWords(request()))}
              <ExternalLink aria-hidden="true" />
            </a>
            <Note>Rebuilt from the request log; opens in a new tab</Note>
          </div>
        </Show>
      </PageHeader>
      <div class="flex flex-wrap items-center gap-1.5">
        <Badge variant={request().outcome === "error" ? "danger" : "outline"}>
          {outcomeText(request())}
        </Badge>
        <Show when={props.answer.requestRole}>
          {(role) => <Badge>{roleWords[role()]}</Badge>}
        </Show>
        {segmentBadge(props.answer.segment)}
        <Show when={reported(request())}>
          <ReportedMark />
        </Show>
      </div>
      <Identifier value={request().id} label="request id" />
      <Tags aria-label="What the request was made with">
        <For each={tags()} keyed={(tag) => tag.dimension}>
          {(tag) => (
            <Tag
              dimension={tag().label}
              title={`The sessions of ${tag().label.toLowerCase()} ${nameOf(tag().dimension, tag().value)}`}
              render={(rendered) => (
                <Link
                  {...rendered}
                  to="/sessions"
                  search={{
                    ...(range === undefined ? {} : { range }),
                    [tag().dimension]: [tag().value],
                  }}
                />
              )}
            >
              {tag().dimension === "pool" ? props.markOf(tag().value) : null}
              <span title={tag().value}>
                {nameOf(tag().dimension, tag().value)}
              </span>
            </Tag>
          )}
        </For>
      </Tags>
      <Facts request={request()} followedBy={props.answer.followedBy} />
    </header>
  );
}
