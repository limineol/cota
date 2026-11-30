import {
  CodeBlock,
  Prose,
  ProseButton,
  ProseCode,
  ProseHeading,
  ProseItem,
  ProseLink,
  ProseList,
  ProseParagraph,
  ProseStrong,
} from "@cota/ui/components/prose";
import { createMemo, createSignal, For, Show } from "solid-js";
import { blocksOf, fencesOf, inlinesOf } from "#shared/domain/text.ts";
import { counted, plural } from "#shared/words.ts";

/** The most lines, and characters, a text shows before "Show all". */
const clampedLines = 24;
const clampedCharacters = 2400;

/** A text's first lines up to the clamp, or null when the whole text fits. */
export const clampOf = (text: string): string | null => {
  const lines = text.split("\n");
  const kept = lines.slice(0, clampedLines).join("\n");
  const shown =
    kept.length > clampedCharacters
      ? kept.slice(
          0,
          kept.lastIndexOf("\n", clampedCharacters) + 1 || clampedCharacters,
        )
      : kept;
  return shown.length < text.length ? shown : null;
};

const linesIn = (text: string) => text.split("\n").length;

function Inlines(props: { readonly text: string }) {
  return (
    <For each={inlinesOf(props.text)}>
      {(piece) => {
        if (piece.kind === "code") return <ProseCode>{piece.text}</ProseCode>;
        if (piece.kind === "strong") {
          return <ProseStrong>{piece.text}</ProseStrong>;
        }
        if (piece.kind === "link") {
          return <ProseLink url={piece.url}>{piece.label}</ProseLink>;
        }
        return piece.raw;
      }}
    </For>
  );
}

function Blocks(props: { readonly prose: string }) {
  return (
    <For each={blocksOf(props.prose)}>
      {(block) => {
        if (block.kind === "space") return null;
        if (block.kind === "heading") {
          return (
            <ProseHeading>
              <Inlines text={block.text} />
            </ProseHeading>
          );
        }
        if (block.kind === "list") {
          return (
            <ProseList ordered={block.ordered}>
              <For each={block.items}>
                {(item) => (
                  <ProseItem>
                    <Inlines text={item} />
                  </ProseItem>
                )}
              </For>
            </ProseList>
          );
        }
        return (
          <ProseParagraph>
            <Inlines text={block.text} />
          </ProseParagraph>
        );
      }}
    </For>
  );
}

/** Text a model or a person wrote, as paragraphs, headings, lists and fenced code, never as HTML. */
export function Markdown(props: { readonly text: string }) {
  return (
    <Prose>
      <For each={fencesOf(props.text)}>
        {(piece) =>
          piece.kind === "code" ? (
            <CodeBlock aria-label={piece.language || undefined}>
              {piece.code}
            </CodeBlock>
          ) : (
            <Blocks prose={piece.raw} />
          )
        }
      </For>
    </Prose>
  );
}

/** A long text's first lines, with "Show all" for the rest. */
export function ClampedMarkdown(props: { readonly text: string }) {
  const [all, setAll] = createSignal(false);
  const clamp = createMemo(() => clampOf(props.text));
  return (
    <Show when={clamp()} fallback={<Markdown text={props.text} />}>
      {(clamped) => (
        <>
          <Markdown text={all() ? props.text : clamped()} />
          <ProseButton onClick={() => setAll(!all())}>
            {all()
              ? "Show less"
              : `Show all ${plural(linesIn(props.text), "line")}, ${counted(props.text.length)} characters`}
          </ProseButton>
        </>
      )}
    </Show>
  );
}

/** Text as it was given, in mono, its first lines with "Show all" for the rest when it is long. */
export function ClampedCode(props: {
  readonly text: string;
  readonly quiet?: boolean;
}) {
  const [all, setAll] = createSignal(false);
  const clamp = createMemo(() => clampOf(props.text));
  return (
    <>
      <CodeBlock quiet={props.quiet ?? false}>
        {clamp() === null || all() ? props.text : clamp()}
      </CodeBlock>
      <Show when={clamp() !== null}>
        <ProseButton onClick={() => setAll(!all())}>
          {all()
            ? "Show less"
            : `Show all ${plural(linesIn(props.text), "line")}`}
        </ProseButton>
      </Show>
    </>
  );
}
