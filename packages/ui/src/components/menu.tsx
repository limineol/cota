import { DropdownMenu as MenuPrimitive } from "@kobalte/core/dropdown-menu";
import type { JSX } from "@solidjs/web";
import { cn } from "#lib/utils.ts";
import { ChevronDown } from "./icons.tsx";

/**
 * Actions in a menu that opens under an outlined button: `icon` and `label`
 * name the button; each item does one thing and closes the menu.
 */
function Menu(props: {
  label: string;
  icon?: JSX.Element;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <MenuPrimitive placement="bottom-start" gutter={4} modal={false}>
      <MenuPrimitive.Trigger
        data-slot="menu"
        class={cn(
          "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-control border border-border-strong bg-surface pr-1.5 pl-2.5 text-sm font-medium whitespace-nowrap text-text transition-state outline-none select-none hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text data-expanded:bg-surface-2 [&_svg]:size-3.5 [&_svg]:shrink-0",
          props.class,
        )}
      >
        {props.icon}
        {props.label}
        <ChevronDown class="text-text-3" />
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content class="isolate z-50 max-h-(--kb-popper-content-available-height) w-max max-w-[min(28rem,calc(100vw-2rem))] min-w-64 origin-(--kb-popper-content-transform-origin) overflow-y-auto rounded-panel border border-border-strong bg-surface p-1 text-base text-text outline-none data-expanded:animate-in data-expanded:fade-in-0 data-closed:animate-out data-closed:fade-out-0">
          {props.children}
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive>
  );
}

/**
 * One action: its `title`, in mono when it is code, and under it a quiet
 * `detail` of what it is.
 */
function MenuItem(props: {
  title: JSX.Element;
  detail?: JSX.Element;
  code?: boolean;
  onClick: () => void;
  class?: string;
}) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-item"
      onSelect={() => props.onClick()}
      class={cn(
        "flex cursor-pointer flex-col gap-0.5 rounded-control px-2 py-1.5 outline-none select-none data-highlighted:bg-surface-2",
        props.class,
      )}
    >
      <span class={cn("truncate text-text", props.code && "font-mono text-sm")}>
        {props.title}
      </span>
      {props.detail === undefined ? null : (
        <span class="truncate text-sm text-text-3 tabular-nums">
          {props.detail}
        </span>
      )}
    </MenuPrimitive.Item>
  );
}

/** Items under a quiet label that says what they are. */
function MenuGroup(props: {
  label: JSX.Element;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <MenuPrimitive.Group data-slot="menu-group" class={props.class}>
      <MenuPrimitive.GroupLabel class="px-2 pt-1 pb-1.5 text-sm text-pretty text-text-3">
        {props.label}
      </MenuPrimitive.GroupLabel>
      {props.children}
    </MenuPrimitive.Group>
  );
}

/** A line in place of the items, when there are none. */
function MenuNote(props: { class?: string; children: JSX.Element }) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-note"
      disabled
      class={cn("px-2 py-1.5 text-sm text-text-3", props.class)}
    >
      {props.children}
    </MenuPrimitive.Item>
  );
}

export { Menu, MenuGroup, MenuItem, MenuNote };
