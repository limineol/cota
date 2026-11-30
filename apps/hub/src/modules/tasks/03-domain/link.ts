import { Schema } from "effect";

export const Kind = Schema.Literals([
  "linear-issue",
  "github-pull",
  "github-issue",
  "notion-page",
  "link",
]);
export type Kind = typeof Kind.Type;

export interface Reading {
  readonly kind: Kind;
  /** What the link is shown as when it has no label. */
  readonly text: string;
}

const linearIdentifier = /^[A-Za-z0-9_]+-[0-9]+$/;
const digitsOnly = /^[0-9]+$/;

const githubOf = (segments: ReadonlyArray<string>): Reading | undefined => {
  const [owner, repository, what, n] = segments;
  if (
    owner === undefined ||
    owner === "" ||
    repository === undefined ||
    repository === "" ||
    n === undefined ||
    !digitsOnly.test(n)
  ) {
    return undefined;
  }
  const text = `${repository}#${n}`;
  if (what === "pull") return { kind: "github-pull", text };
  if (what === "issues") return { kind: "github-issue", text };
  return undefined;
};

const linearOf = (segments: ReadonlyArray<string>): Reading | undefined => {
  const [workspace, issue, identifier] = segments;
  if (
    workspace === undefined ||
    workspace === "" ||
    issue !== "issue" ||
    identifier === undefined ||
    !linearIdentifier.test(identifier)
  ) {
    return undefined;
  }
  return { kind: "linear-issue", text: identifier.toUpperCase() };
};

const isNotion = (host: string): boolean =>
  host === "notion.so" ||
  host === "www.notion.so" ||
  host.endsWith(".notion.site");

/** A link's kind and text, read from its URL alone by the first row of the tasks spec's Links that matches (TK5). */
export const readingOf = (url: string): Reading => {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").slice(1);
  const read =
    host === "linear.app"
      ? linearOf(segments)
      : host === "github.com"
        ? githubOf(segments)
        : isNotion(host)
          ? { kind: "notion-page" as const, text: "Notion page" }
          : undefined;
  return read ?? { kind: "link", text: host };
};

/** What a link is shown as: its label, when it has one, else its kind's text. */
export const shownOf = (url: string, label: string): string =>
  label === "" ? readingOf(url).text : label;
