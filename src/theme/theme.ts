import { createContext, createEffect, createSignal, useContext } from "solid-js";
import { isOneOf } from "../station/one-of.ts";

export type Theme = "dark" | "light";

const THEMES: Readonly<Record<Theme, true>> = { dark: true, light: true };
/** Where this tablet remembers it. */
const KEY = "ritual.theme";

export interface ThemeSwitch {
  readonly theme: Theme;
  toggle(): void;
  choose(theme: Theme): void;
}

/** Dark, unless someone chose light on this tablet. It doesn't follow the tablet's own setting, because dark comes first. */
export function createTheme(): ThemeSwitch {
  const [theme, setTheme] = createSignal<Theme>(remembered() ?? "dark");
  createEffect(
    () => theme(),
    (now) => {
      document.documentElement.dataset.theme = now;
      remember(now);
    },
  );
  return {
    get theme() {
      return theme();
    },
    toggle() {
      setTheme((now) => (now === "dark" ? "light" : "dark"));
    },
    choose(theme) {
      setTheme(theme);
    },
  };
}

export const ThemeContext = createContext<ThemeSwitch>();
export const useTheme = (): ThemeSwitch => useContext(ThemeContext);

// A browser may refuse to store anything. Then the choice only lasts until the page is closed.
function remembered(): Theme | undefined {
  try {
    const stored = localStorage.getItem(KEY) ?? "";
    return isOneOf(THEMES, stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

function remember(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // It's only a preference.
  }
}
