import { Dialog } from "@kobalte/core/dialog";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createContext, createUniqueId, omit, useContext } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { Search } from "./icons.tsx";

const PaletteClose = createContext<() => void>();

/**
 * The command palette: a dialog over a scrim near the top of the screen,
 * named by `label`, which puts the focus in its field when it opens, holds it
 * while open and gives it back when it closes.
 */
function Palette(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  class?: string | undefined;
  children: JSX.Element;
}) {
  let popup: HTMLDivElement | undefined;
  let opener: HTMLElement | undefined;
  /* Kobalte gives the focus back a frame after the content has gone, and the browser has put it on the body by then. */
  const restore = () => opener?.focus({ preventScroll: true });
  const close = () => {
    restore();
    props.onOpenChange(false);
  };
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => (open ? props.onOpenChange(true) : close())}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          data-slot="palette-scrim"
          class="fixed inset-0 z-40 bg-bg/70"
        />
        <Dialog.Content
          data-slot="palette"
          ref={popup}
          onOpenAutoFocus={(event) => {
            const focused = document.activeElement;
            if (
              focused instanceof HTMLElement &&
              focused !== document.body &&
              !popup?.contains(focused)
            ) {
              opener = focused;
            }
            const field =
              popup?.querySelector<HTMLElement>("[role=combobox]") ?? null;
            if (field === null) return;
            event.preventDefault();
            field.focus();
          }}
          onCloseAutoFocus={restore}
          class={cn(
            "fixed inset-x-0 top-3 z-50 mx-auto flex max-h-[min(35rem,calc(100dvh-1.5rem))] w-[min(40rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-card border border-border-strong bg-surface text-text outline-none wide:top-[12vh] wide:max-h-[min(35rem,76dvh)]",
            props.class,
          )}
        >
          <Dialog.Title class="sr-only">{props.label}</Dialog.Title>
          <PaletteClose value={close}>{props.children}</PaletteClose>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}

/** A key of a shortcut, boxed, as the palette writes the keys it takes. */
function PaletteKey(props: ComponentProps<"kbd">) {
  const rest = omit(props, "class");
  return (
    <kbd
      data-slot="palette-key"
      class={cn(
        "inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-block border border-border-strong px-1 font-sans text-xs font-normal text-text-3",
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * The palette's field across its top, behind a magnifier, with `esc` at its
 * end as the button that closes it; the input takes the props given.
 */
function PaletteField(
  props: ComponentProps<"input"> & { closeLabel?: string | undefined },
) {
  const rest = omit(props, "class", "closeLabel");
  const close = useContext(PaletteClose);
  return (
    <div
      data-slot="palette-field"
      class="flex h-13 shrink-0 items-center gap-2.5 border-b border-border pr-3 pl-4"
    >
      <Search class="size-4 shrink-0 text-text-3" />
      <input
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded="true"
        spellcheck={false}
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        class={cn(
          "h-full min-w-0 flex-1 bg-transparent text-lg text-text outline-none placeholder:text-text-3 [&::-webkit-search-cancel-button]:hidden",
          props.class,
        )}
        {...rest}
      />
      <button
        type="button"
        onClick={() => close?.()}
        class="flex cursor-pointer rounded-control p-0.5 outline-none transition-state hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-text"
      >
        <span class="sr-only">{props.closeLabel ?? "Close"}</span>
        <PaletteKey aria-hidden="true">esc</PaletteKey>
      </button>
    </div>
  );
}

/**
 * The results, a listbox the field drives, which scrolls when they do not
 * fit; while there are none (`empty`), only what its groups say, and no
 * listbox.
 */
function PaletteList(
  props: ComponentProps<"div"> & { empty?: boolean | undefined },
) {
  const rest = omit(props, "empty", "aria-label", "class");
  return (
    <div
      data-slot="palette-list"
      {...(props.empty
        ? {}
        : { role: "listbox", "aria-label": props["aria-label"] })}
      class={cn(
        "min-h-0 flex-1 scroll-py-1.5 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Results of one kind under a small quiet head, set off from the group before by a hairline. */
function PaletteGroup(props: {
  label: string;
  class?: string | undefined;
  children: JSX.Element;
}) {
  const head = createUniqueId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a listbox's options are grouped by role="group"; a fieldset is for form controls
    <div
      data-slot="palette-group"
      role="group"
      aria-labelledby={head}
      class={cn(
        "[&+&]:mt-1.5 [&+&]:border-t [&+&]:border-border [&+&]:pt-1.5",
        props.class,
      )}
    >
      <div
        id={head}
        class="sticky -top-1.5 z-10 bg-surface px-2.5 pt-1.5 pb-1 text-xs font-medium text-text-3"
      >
        {props.label}
      </div>
      {props.children}
    </div>
  );
}

/**
 * One result, an option of the list, drawn as `render` (a link): `icon`, its
 * name, a quiet `detail` at its end, and `secondary` lines under its name.
 * The `active` one is filled and says that Enter opens it.
 */
function PaletteItem(
  props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & {
    render?: Render<HTMLAnchorElement> | undefined;
    icon?: JSX.Element;
    detail?: JSX.Element;
    secondary?: JSX.Element;
    active?: boolean | undefined;
  },
) {
  const rest = omit(
    props,
    "render",
    "icon",
    "detail",
    "secondary",
    "active",
    "class",
    "children",
  );
  return (
    <Rendering
      tag="a"
      render={props.render}
      role="option"
      tabindex={-1}
      aria-selected={props.active ? "true" : "false"}
      data-active={props.active ? "" : undefined}
      class={cn(
        "grid min-h-9 cursor-pointer grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-2.5 rounded-control px-2.5 py-2 text-text outline-none select-none data-active:bg-surface-2",
        props.class,
      )}
      {...rest}
    >
      <span class="flex h-5 items-center justify-center text-text-3 [&_svg]:size-4 [&_svg]:shrink-0">
        {props.icon}
      </span>
      <span class="flex min-w-0 flex-col gap-0.5">
        <span class="truncate leading-5">{props.children}</span>
        {props.secondary === undefined ? null : (
          <span class="text-sm text-text-2">{props.secondary}</span>
        )}
      </span>
      <span class="flex h-5 items-center gap-2 text-sm whitespace-nowrap text-text-3">
        {props.detail}
        {props.active ? (
          <span aria-hidden="true" class="hidden items-center gap-1 wide:flex">
            Open <PaletteKey>↵</PaletteKey>
          </span>
        ) : null}
      </span>
    </Rendering>
  );
}

/** The part of a name or a snippet that the text typed matched. */
function PaletteMark(props: ComponentProps<"mark">) {
  const rest = omit(props, "class");
  return (
    <mark
      data-slot="palette-mark"
      class={cn(
        "rounded-block bg-surface-3 px-px font-medium text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

/** An id under a name, in mono, when the text was found in the id. */
function PaletteId(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="palette-id"
      class={cn("font-mono text-sm", props.class)}
      {...rest}
    />
  );
}

/** A quiet line of a result under its name, such as a snippet, held to two lines. */
function PaletteSnippet(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="palette-snippet"
      class={cn("line-clamp-2 break-words", props.class)}
      {...rest}
    />
  );
}

/** A line in a group in place of its results: while they are read, when there are none, or when the read failed. */
function PaletteNote(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="palette-note"
      class={cn("m-0 px-2.5 pt-0.5 pb-2 text-sm text-text-3", props.class)}
      {...rest}
    />
  );
}

/** The keys the palette takes, under its results, from the `wide` breakpoint, and `end`, such as how many there are. */
function PaletteFoot(props: { end?: JSX.Element; class?: string | undefined }) {
  return (
    <div
      data-slot="palette-foot"
      class={cn(
        "flex shrink-0 items-center gap-4 border-t border-border px-4 py-2 text-xs text-text-3",
        props.class,
      )}
    >
      <span aria-hidden="true" class="hidden items-center gap-1 wide:flex">
        <PaletteKey>↑</PaletteKey>
        <PaletteKey>↓</PaletteKey> to move
      </span>
      <span aria-hidden="true" class="hidden items-center gap-1 wide:flex">
        <PaletteKey>↵</PaletteKey> to open
      </span>
      <span aria-hidden="true" class="hidden items-center gap-1 wide:flex">
        <PaletteKey>esc</PaletteKey> to close
      </span>
      {props.end === undefined ? null : (
        <span class="ml-auto tabular-nums">{props.end}</span>
      )}
    </div>
  );
}

export {
  Palette,
  PaletteField,
  PaletteFoot,
  PaletteGroup,
  PaletteId,
  PaletteItem,
  PaletteKey,
  PaletteList,
  PaletteMark,
  PaletteNote,
  PaletteSnippet,
};
