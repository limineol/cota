import { Button } from "@cota/ui/components/button";
import {
  CircleAlert,
  GitPullRequest,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  MessagesSquare,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  SquareTerminal,
  Sun,
} from "@cota/ui/components/icons";
import { Segmented } from "@cota/ui/components/segmented";
import {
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
} from "@cota/ui/components/sidebar";
import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { createSignal, onSettled, Show } from "solid-js";
import { useApiMutation } from "#shared/api.ts";
import { useDisplayNames } from "#shared/names.tsx";
import { signedOut } from "#shared/sign-in.ts";
import { type Theme, useTheme } from "#shared/theme.tsx";
import { CommandPalette } from "./palette.tsx";

const collapsedKey = "cota-sidebar";

const storedCollapsed = () => {
  try {
    return localStorage.getItem(collapsedKey) === "collapsed";
  } catch {
    return false;
  }
};

const keepCollapsed = (collapsed: boolean) => {
  try {
    localStorage.setItem(collapsedKey, collapsed ? "collapsed" : "expanded");
  } catch {
    // A browser that refuses storage keeps the choice for this page only.
  }
};

const themes = (): ReadonlyArray<{
  readonly value: Theme;
  readonly label: string;
  readonly icon: JSX.Element;
}> => [
  { value: "system", label: "System theme", icon: <Monitor /> },
  { value: "light", label: "Light theme", icon: <Sun /> },
  { value: "dark", label: "Dark theme", icon: <Moon /> },
];

const onApple = () => {
  try {
    return /Mac|iPhone|iPad/.test(navigator.platform);
  } catch {
    return false;
  }
};

/** The palette's shortcut as this computer's keyboard writes it. */
const shortcut = onApple() ? "⌘K" : "Ctrl K";

/** Whether a key pressed in this element is typed into it. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement);

/** Opens the palette on ⌘K or Ctrl+K anywhere, and on / where nothing is typed into, and closes it on ⌘K or Ctrl+K again. */
const usePaletteKeys = (toggle: (open?: boolean) => void) =>
  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = event.metaKey || event.ctrlKey;
      if (command && !event.altKey && !event.shiftKey && event.key === "k") {
        event.preventDefault();
        toggle();
        return;
      }
      if (
        event.key === "/" &&
        !command &&
        !event.altKey &&
        !isTyping(event.target)
      ) {
        event.preventDefault();
        toggle(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

function Navigation(props: {
  readonly collapsed: boolean;
  readonly onToggle?: () => void;
  readonly onNavigate?: () => void;
  readonly onSearch: () => void;
}) {
  const { theme, choose } = useTheme();
  const signOut = useApiMutation(
    (_: undefined) => (client) => client["sign-in"].signOut(),
    async (_, queries) => signedOut(queries),
  );
  const navigated = () => props.onNavigate?.();
  return (
    <>
      <SidebarBrand>Cota</SidebarBrand>
      <SidebarItem
        icon={<Search />}
        label="Search"
        shortcut={shortcut}
        aria-keyshortcuts="Meta+K Control+K /"
        onClick={() => props.onSearch()}
        class="mt-3"
      />
      <SidebarNav aria-label="Primary" class="mt-1.5">
        <SidebarItem
          render={(rendered) => (
            <Link
              {...rendered}
              to="/"
              activeOptions={{ exact: true }}
              onClick={navigated}
            />
          )}
          icon={<LayoutGrid />}
          label="Overview"
        />
        <SidebarItem
          render={(rendered) => (
            <Link {...rendered} to="/sessions" onClick={navigated} />
          )}
          icon={<MessagesSquare />}
          label="Sessions"
        />
        <SidebarItem
          render={(rendered) => (
            <Link {...rendered} to="/board" onClick={navigated} />
          )}
          icon={<List />}
          label="Board"
        />
        <SidebarItem
          render={(rendered) => (
            <Link {...rendered} to="/pull-requests" onClick={navigated} />
          )}
          icon={<GitPullRequest />}
          label="Pull requests"
        />
        <SidebarItem
          render={(rendered) => (
            <Link {...rendered} to="/errors" onClick={navigated} />
          )}
          icon={<CircleAlert />}
          label="Errors"
        />
        <SidebarItem
          render={(rendered) => (
            <Link {...rendered} to="/sql" onClick={navigated} />
          )}
          icon={<SquareTerminal />}
          label="SQL"
        />
        <SidebarItem
          render={(rendered) => (
            <Link {...rendered} to="/settings" onClick={navigated} />
          )}
          icon={<Settings />}
          label="Settings"
        />
      </SidebarNav>
      <SidebarFooter>
        <Segmented
          label="Theme"
          value={theme()}
          options={themes()}
          onValueChange={choose}
          iconOnly
          orientation={props.collapsed ? "vertical" : "horizontal"}
          class={
            props.collapsed ? "mb-1.5 self-center" : "mb-1.5 ml-1 self-start"
          }
        />
        <Show when={props.onToggle}>
          {(onToggle) => (
            <SidebarItem
              icon={props.collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
              label={
                props.collapsed ? "Expand the sidebar" : "Collapse the sidebar"
              }
              onClick={() => onToggle()()}
            />
          )}
        </Show>
        <SidebarItem
          icon={<LogOut />}
          label="Sign out"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate(undefined)}
        />
      </SidebarFooter>
    </>
  );
}

/** The sidebar, or below 761px a top bar and a drawer, around the signed-in owner's screens. */
export function Shell(props: { readonly children: JSX.Element }) {
  useDisplayNames();
  const [collapsed, setCollapsed] = createSignal(storedCollapsed());
  const [drawer, setDrawer] = createSignal(false);
  const [palette, setPalette] = createSignal(false);
  usePaletteKeys((open) => setPalette((now) => open ?? !now));
  const toggle = () => {
    keepCollapsed(!collapsed());
    setCollapsed(!collapsed());
  };
  return (
    <SidebarLayout>
      <SkipLink href="#main">Skip to content</SkipLink>
      <SidebarTopBar>
        <SidebarDrawer
          open={drawer()}
          onOpenChange={setDrawer}
          title="Navigation"
          trigger={(rendered) => (
            <Button
              {...rendered}
              variant="ghost"
              size="icon"
              aria-label="Open the navigation"
            >
              <Menu />
            </Button>
          )}
        >
          <Navigation
            collapsed={false}
            onNavigate={() => setDrawer(false)}
            onSearch={() => {
              setDrawer(false);
              setPalette(true);
            }}
          />
        </SidebarDrawer>
        <SidebarBrand>Cota</SidebarBrand>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Search"
          aria-keyshortcuts="Meta+K Control+K /"
          class="ml-auto"
          onClick={() => setPalette(true)}
        >
          <Search />
        </Button>
      </SidebarTopBar>
      <Sidebar collapsed={collapsed()}>
        <Navigation
          collapsed={collapsed()}
          onToggle={toggle}
          onSearch={() => setPalette(true)}
        />
      </Sidebar>
      <SidebarMain id="main">{props.children}</SidebarMain>
      <CommandPalette open={palette()} onOpenChange={setPalette} />
    </SidebarLayout>
  );
}
