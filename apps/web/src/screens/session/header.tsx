import { Identifier } from "@cota/ui/components/identifier";
import { Note } from "@cota/ui/components/note";
import { PageDescription, PageTitle } from "@cota/ui/components/page";
import { Tag, Tags } from "@cota/ui/components/tag";
import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { For, Show } from "solid-js";
import { rememberedList } from "#shared/last-list.ts";
import { type Kind, useNameOf } from "#shared/names.tsx";
import { onlyReported, ReportedMark } from "#shared/reported.tsx";
import type { Dimension } from "#shared/sessions-search.ts";
import type { SessionAnswer } from "./queries.ts";

type Row = SessionAnswer["session"];

const withoutSession = "request:";

const longest = 160;

/** The session's title, the first line of its first prompt without one, or what it is without either. */
export const headingOf = (row: Row) => {
  if (row.title !== null) return row.title.text;
  const line = row.firstPrompt?.split("\n").find((each) => each.trim() !== "");
  if (line !== undefined) {
    const trimmed = line.trim();
    return trimmed.length > longest
      ? `${trimmed.slice(0, longest - 1)}…`
      : trimmed;
  }
  return row.id.startsWith(withoutSession)
    ? "A request without a session"
    : "Untitled session";
};

function Source(props: { readonly row: Row }) {
  const nameOf = useNameOf();
  return (
    <>
      {(() => {
        const title = props.row.title;
        if (title === null) {
          return props.row.firstPrompt === null
            ? null
            : "Untitled; the first line of its first prompt";
        }
        if (title.source === "generated") {
          return "A title the client had a model write";
        }
        return title.machine === null
          ? "A title reported by a machine"
          : `A title reported by ${nameOf("machine", title.machine)}`;
      })()}
    </>
  );
}

const tagged: ReadonlyArray<{
  readonly key: "pools" | "projects" | "clients" | "machines" | "models";
  readonly dimension: Dimension & Kind;
  readonly label: string;
}> = [
  { key: "pools", dimension: "pool", label: "Pool" },
  { key: "projects", dimension: "project", label: "Project" },
  { key: "clients", dimension: "client", label: "Client" },
  { key: "machines", dimension: "machine", label: "Machine" },
  { key: "models", dimension: "model", label: "Model" },
];

/** What a reported session is, and what its client's record cannot show. */
function FromARecord(props: { readonly row: Row }) {
  const nameOf = useNameOf();
  const clients = () =>
    props.row.clients.map((client) => nameOf("client", client));
  return (
    <Note>
      Reported by its machine from {clients().join(" and ")}'s own record: what
      the client wrote down, not what it sent. A record has no system prompt, no
      tool definitions, no upstream status, no time to first byte and no quota
      headers.
    </Note>
  );
}

export function Header(props: {
  readonly row: Row;
  readonly markOf: (pool: string) => JSX.Element;
}) {
  const nameOf = useNameOf();
  const { range } = rememberedList();
  const reported = () => onlyReported(props.row.origins);
  const tags = () =>
    tagged.flatMap(({ key, dimension, label }) =>
      props.row[key].map((value) => ({ dimension, label, value })),
    );
  return (
    <header class="mb-6 flex flex-col gap-3">
      <div>
        <PageTitle>{headingOf(props.row)}</PageTitle>
        <PageDescription>
          <Source row={props.row} />
        </PageDescription>
      </div>
      <Show when={reported()}>
        <div class="flex flex-wrap items-center gap-1.5">
          <ReportedMark />
        </div>
      </Show>
      <Identifier value={props.row.id} label="session id" />
      <Tags aria-label="What the session was made with">
        <For each={tags()} keyed={(tag) => `${tag.dimension}:${tag.value}`}>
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
      <Show when={reported()}>
        <FromARecord row={props.row} />
      </Show>
    </header>
  );
}
