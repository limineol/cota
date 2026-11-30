import type { ComponentProps, JSX } from "@solidjs/web";
import { createRenderEffect, For, omit, Repeat } from "solid-js";
import { cn } from "#lib/utils.ts";

/** What a piece of code is, for its tone. */
type CodeTone =
  | "keyword"
  | "name"
  | "quoted"
  | "string"
  | "number"
  | "comment"
  | "punctuation"
  | "space";

interface CodePiece {
  readonly kind: CodeTone;
  readonly text: string;
}

const tones: Record<CodeTone, string> = {
  keyword: "font-semibold text-text",
  name: "text-text",
  quoted: "text-text",
  string: "text-text-2",
  number: "font-medium text-text",
  comment: "text-text-3 italic",
  punctuation: "text-text-3",
  space: "",
};

const indent = "  ";

/** A panel holding an editor and the bar of its actions. */
function CodeEditorPanel(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="code-editor-panel"
      class={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-surface transition-state has-[[data-slot=code-editor-input]:focus-visible]:border-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The actions under an editor: a run, its shortcut and what goes with them. */
function CodeEditorBar(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="code-editor-bar"
      class={cn(
        "flex flex-wrap items-center gap-2 border-t border-border px-3 py-2.5",
        props.class,
      )}
      {...rest}
    />
  );
}

/** A quiet figure at the end of the bar, such as how many lines the code has. */
function CodeEditorStatus(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="code-editor-status"
      class={cn("ml-auto text-sm text-text-3 tabular-nums", props.class)}
      {...rest}
    />
  );
}

/**
 * Code typed into a textarea laid over a toned copy of its text, with line
 * numbers. `pieces` are the text cut into tones, which must put together to
 * `value`. Tab indents by two spaces, unless Escape was pressed just before,
 * so that Tab can still leave the editor; ⌘↵ or Ctrl+↵ calls `onRun`.
 */
function CodeEditor(
  props: Omit<ComponentProps<"textarea">, "value" | "onInput" | "children"> & {
    value: string;
    pieces: ReadonlyArray<CodePiece>;
    onValueChange: (value: string) => void;
    onRun: () => void;
  },
) {
  const rest = omit(
    props,
    "value",
    "pieces",
    "onValueChange",
    "onRun",
    "class",
    "ref",
  );
  let field: HTMLTextAreaElement | undefined;
  let toned: HTMLPreElement | undefined;
  let gutter: HTMLDivElement | undefined;
  let released = false;

  const onKeyDown: JSX.EventHandler<HTMLTextAreaElement, KeyboardEvent> = (
    event,
  ) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      props.onRun();
      return;
    }
    if (event.key === "Escape") {
      released = true;
      return;
    }
    if (event.key === "Tab" && !event.shiftKey && !event.altKey && !released) {
      event.preventDefault();
      const field = event.currentTarget;
      field.setRangeText(
        indent,
        field.selectionStart,
        field.selectionEnd,
        "end",
      );
      props.onValueChange(field.value);
      return;
    }
    released = false;
  };

  const view = (
    <div
      data-slot="code-editor"
      class={cn(
        "grid h-60 min-h-32 resize-y grid-cols-[auto_minmax(0,1fr)] overflow-hidden font-mono text-sm leading-5",
        props.class,
      )}
    >
      <div
        ref={gutter}
        aria-hidden="true"
        class="flex min-w-11 flex-col overflow-hidden border-r border-border pt-3 pr-2.5 pb-8 pl-3 text-right text-text-3 tabular-nums select-none"
      >
        <Repeat count={props.value.split("\n").length}>
          {(line) => <span>{line + 1}</span>}
        </Repeat>
      </div>
      <div class="relative min-w-0">
        <pre
          ref={toned}
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 m-0 overflow-hidden pt-3 pr-8 pb-8 pl-3.5 font-mono whitespace-pre text-text [tab-size:2]"
        >
          <For each={props.pieces} keyed={false}>
            {(piece) => (
              <>
                {piece().kind === "space" ? (
                  piece().text
                ) : (
                  <span class={tones[piece().kind]}>{piece().text}</span>
                )}
              </>
            )}
          </For>
          {"\n"}
        </pre>
        <textarea
          ref={[(element) => (field = element), props.ref]}
          data-slot="code-editor-input"
          onInput={(event) => props.onValueChange(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          onScroll={(event) => {
            const { scrollTop, scrollLeft } = event.currentTarget;
            if (toned !== undefined) {
              toned.scrollTop = scrollTop;
              toned.scrollLeft = scrollLeft;
            }
            if (gutter !== undefined) gutter.scrollTop = scrollTop;
          }}
          spellcheck={false}
          autocapitalize="off"
          autocomplete="off"
          autocorrect="off"
          wrap="off"
          class="absolute inset-0 m-0 resize-none overflow-auto border-0 bg-transparent px-3.5 py-3 font-mono whitespace-pre text-transparent caret-text outline-none [scrollbar-width:thin] [tab-size:2] selection:bg-text/20 selection:text-transparent"
          {...rest}
        />
      </div>
    </div>
  );
  createRenderEffect(
    () => props.value,
    (value) => {
      if (field !== undefined && field.value !== value) field.value = value;
    },
  );
  return view;
}

/** A key of a shortcut, as it is written on the control it works. */
function Kbd(props: ComponentProps<"kbd">) {
  const rest = omit(props, "class");
  return (
    <kbd
      data-slot="kbd"
      class={cn("font-sans text-sm font-normal opacity-75", props.class)}
      {...rest}
    />
  );
}

export {
  CodeEditor,
  CodeEditorBar,
  CodeEditorPanel,
  CodeEditorStatus,
  type CodePiece,
  type CodeTone,
  Kbd,
};
