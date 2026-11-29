import { describe, expect, it } from "@effect/vitest";
import { readingOf, shownOf } from "./link.ts";

describe("task links", () => {
  it("reads each kind from its URL alone, by the first row of the spec's Links that matches", () => {
    expect(
      [
        "https://linear.app/acme/issue/lin-123",
        "https://Linear.App/acme/issue/OPS_2-7/a-title",
        "https://linear.app/acme/issue/LIN-1/",
        "https://linear.app//issue/LIN-1",
        "https://linear.app/acme/issue/LIN",
        "https://linear.app/acme/issue/-1",
        "https://github.com/acme/cota/pull/28",
        "https://GitHub.com/acme/cota/pull/28/files?w=1",
        "https://github.com/acme/cota/issues/7",
        "https://github.com/acme/cota/issues/7/",
        "https://github.com/acme/cota/pull/7a",
        "https://github.com/acme/cota/discussions/7",
        "https://github.com/acme//pull/7",
        "https://gist.github.com/acme/cota/pull/7",
        "https://notion.so/Plan-1a2b",
        "https://www.notion.so/Plan-1a2b",
        "https://acme.notion.site/Plan",
        "https://notion.site/Plan",
        "https://www.notion.so.example.com/Plan",
        "http://example.com:8080/a?b=c#d",
      ].map(readingOf),
    ).toEqual([
      { kind: "linear-issue", text: "LIN-123" },
      { kind: "linear-issue", text: "OPS_2-7" },
      { kind: "linear-issue", text: "LIN-1" },
      { kind: "link", text: "linear.app" },
      { kind: "link", text: "linear.app" },
      { kind: "link", text: "linear.app" },
      { kind: "github-pull", text: "cota#28" },
      { kind: "github-pull", text: "cota#28" },
      { kind: "github-issue", text: "cota#7" },
      { kind: "github-issue", text: "cota#7" },
      { kind: "link", text: "github.com" },
      { kind: "link", text: "github.com" },
      { kind: "link", text: "github.com" },
      { kind: "link", text: "gist.github.com" },
      { kind: "notion-page", text: "Notion page" },
      { kind: "notion-page", text: "Notion page" },
      { kind: "notion-page", text: "Notion page" },
      { kind: "link", text: "notion.site" },
      { kind: "link", text: "www.notion.so.example.com" },
      { kind: "link", text: "example.com" },
    ]);
  });

  it("shows a link by its label when it has one, else by its kind's text", () => {
    expect([
      shownOf("https://github.com/acme/cota/pull/28", ""),
      shownOf("https://github.com/acme/cota/pull/28", "The tasks module"),
      shownOf("https://example.com/a", ""),
    ]).toEqual(["cota#28", "The tasks module", "example.com"]);
  });
});
