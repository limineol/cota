import type { JSX } from "@solidjs/web";
import {
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  useContext,
} from "solid-js";

export type Theme = "system" | "light" | "dark";

/* public/theme.js reads the same key before the first paint, so a reload
   never flashes the other theme. */
const key = "cota-theme";
const darkScheme = "(prefers-color-scheme: dark)";

const isTheme = (value: string | null): value is Theme =>
  value === "system" || value === "light" || value === "dark";

const storedTheme = (): Theme => {
  try {
    const value = localStorage.getItem(key);
    return isTheme(value) ? value : "system";
  } catch {
    return "system";
  }
};

export const keepTheme = (theme: Theme) => {
  try {
    localStorage.setItem(key, theme);
  } catch {
    // A browser that refuses storage keeps the choice for this page only.
  }
};

const ThemeContext = createContext<{
  readonly theme: () => Theme;
  readonly choose: (theme: Theme) => void;
}>({ theme: () => "system", choose: () => {} });

export function ThemeProvider(props: { readonly children: JSX.Element }) {
  const [theme, setTheme] = createSignal(storedTheme());
  const [systemDark, setSystemDark] = createSignal(
    matchMedia(darkScheme).matches,
  );
  onSettled(() => {
    const query = matchMedia(darkScheme);
    const follow = () => setSystemDark(query.matches);
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  });
  const isDark = createMemo(
    () => theme() === "dark" || (theme() === "system" && systemDark()),
  );
  createEffect(isDark, (dark) => {
    document.documentElement.classList.toggle("dark", dark);
  });

  const choose = (next: Theme) => {
    keepTheme(next);
    setTheme(next);
  };

  return (
    <ThemeContext value={{ theme, choose }}>{props.children}</ThemeContext>
  );
}

export const useTheme = () => useContext(ThemeContext);
