import type { ComponentProps, JSX } from "@solidjs/web";
import { createContext, omit, Show, useContext } from "solid-js";
import { type Render, type Rendered, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { Mark } from "./mark.tsx";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./sheet.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  type TooltipTriggerProps,
} from "./tooltip.tsx";

const SidebarContext = createContext<{ readonly collapsed: boolean }>({
  collapsed: false,
});

/** Whether the sidebar around the caller is collapsed to its rail of icons. */
const useSidebar = () => useContext(SidebarContext);

/** The page: the sidebar beside the main content from the `wide` breakpoint, a top bar above it below. */
function SidebarLayout(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="sidebar-layout"
      class={cn("min-h-dvh wide:flex", props.class)}
      {...rest}
    />
  );
}

function SkipLink(props: ComponentProps<"a">) {
  const rest = omit(props, "class");
  return (
    <a
      data-slot="skip-link"
      class={cn(
        "fixed top-2 left-3 z-50 -translate-y-16 rounded-control bg-text px-2.5 py-1.5 font-medium text-on-text transition-move outline-none focus-visible:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The sidebar from the `wide` breakpoint: 232px, or a 60px rail of icons when collapsed. */
function Sidebar(props: ComponentProps<"aside"> & { collapsed: boolean }) {
  const rest = omit(props, "collapsed", "class", "children");
  return (
    <SidebarContext
      value={{
        get collapsed() {
          return props.collapsed;
        },
      }}
    >
      <aside
        data-slot="sidebar"
        data-collapsed={props.collapsed ? "" : undefined}
        class={cn(
          "sticky top-0 z-30 hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-border bg-rail px-2.5 pt-3.5 pb-3 text-text-2 transition-[width] duration-(--motion-base) ease-out wide:flex",
          props.collapsed ? "w-[60px]" : "w-[232px]",
          props.class,
        )}
        {...rest}
      >
        {props.children}
      </aside>
    </SidebarContext>
  );
}

/** The bar across the top below the `wide` breakpoint, which opens the sidebar as a drawer. */
function SidebarTopBar(props: ComponentProps<"header">) {
  const rest = omit(props, "class");
  return (
    <header
      data-slot="sidebar-top-bar"
      class={cn(
        "sticky top-0 z-20 flex h-13 items-center gap-1.5 border-b border-border bg-bg/85 px-2 backdrop-blur-md wide:hidden",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The sidebar as a drawer from the left, opened by `trigger`; never collapsed. */
function SidebarDrawer(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: Render;
  title: string;
  children: JSX.Element;
}) {
  return (
    <Sheet open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <SheetTrigger render={props.trigger} />
      <SheetContent class="px-2.5 pt-3.5 pb-3">
        <SheetTitle class="sr-only">{props.title}</SheetTitle>
        <SidebarContext value={{ collapsed: false }}>
          {props.children}
        </SidebarContext>
      </SheetContent>
    </Sheet>
  );
}

/** The mark and the product's name; the name is read but not shown on the rail. */
function SidebarBrand(props: ComponentProps<"div">) {
  const sidebar = useSidebar();
  const rest = omit(props, "class", "children");
  return (
    <div
      data-slot="sidebar-brand"
      class={cn(
        "flex h-9 shrink-0 items-center gap-2.5 px-2.5 text-lg font-semibold tracking-tight whitespace-nowrap text-text",
        props.class,
      )}
      {...rest}
    >
      <Mark />
      <span class={sidebar.collapsed ? "sr-only" : undefined}>
        {props.children}
      </span>
    </div>
  );
}

function SidebarNav(props: ComponentProps<"nav">) {
  const rest = omit(props, "class");
  return (
    <nav
      data-slot="sidebar-nav"
      class={cn("mt-3 flex flex-col gap-0.5", props.class)}
      {...rest}
    />
  );
}

/**
 * A link or button of the sidebar: its icon and its label, and quietly at its
 * end the `shortcut` that does the same, or on the rail its icon alone, with
 * the label in a tooltip. A link marked `aria-current="page"` is drawn as the
 * current page.
 */
function SidebarItem(
  props: TooltipTriggerProps & {
    icon: JSX.Element;
    label: string;
    shortcut?: string;
  },
) {
  const sidebar = useSidebar();
  const rest = omit(props, "render", "icon", "label", "shortcut", "class");
  const item = (rendered: Rendered) => (
    <Rendering
      tag="button"
      render={props.render}
      {...(props.render === undefined ? { type: "button" } : {})}
      class={cn(
        "flex h-8 w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-control px-3 font-medium whitespace-nowrap text-text-2 transition-state outline-none hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text disabled:cursor-default disabled:opacity-50 aria-[current=page]:bg-surface-3 aria-[current=page]:text-text [&_svg]:size-4 [&_svg]:shrink-0",
        props.class,
      )}
      {...rendered}
    >
      {props.icon}
      <span class={sidebar.collapsed ? "sr-only" : "truncate"}>
        {props.label}
      </span>
      {props.shortcut === undefined || sidebar.collapsed ? null : (
        <span
          aria-hidden="true"
          class="ml-auto text-xs font-normal text-text-3"
        >
          {props.shortcut}
        </span>
      )}
    </Rendering>
  );
  return (
    <Show when={sidebar.collapsed} fallback={item(rest)}>
      <Tooltip>
        <TooltipTrigger {...rest} render={item} />
        <TooltipContent side="right">{props.label}</TooltipContent>
      </Tooltip>
    </Show>
  );
}

function SidebarFooter(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="sidebar-footer"
      class={cn(
        "mt-auto flex flex-col gap-0.5 border-t border-border pt-2.5",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The page's main content, focusable so that the skip link can move to it. */
function SidebarMain(props: ComponentProps<"main">) {
  const rest = omit(props, "class");
  return (
    <main
      data-slot="sidebar-main"
      tabindex={-1}
      class={cn("min-w-0 flex-1 outline-none", props.class)}
      {...rest}
    />
  );
}

export {
  Sidebar,
  SidebarBrand,
  SidebarDrawer,
  SidebarFooter,
  SidebarItem,
  SidebarLayout,
  SidebarMain,
  SidebarNav,
  SidebarTopBar,
  SkipLink,
  useSidebar,
};
