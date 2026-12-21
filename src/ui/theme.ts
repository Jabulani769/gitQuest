/**
 * Light/dark theme preference (MVP amendment: toggle in TopNav, Settings
 * screen S13 still deferred). Default is dark; a stored choice wins on load.
 * `prefers-color-scheme` is intentionally not consulted yet.
 * Persisted separately from the game save under the "ui-preferences" key.
 */

export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "ui-preferences";
export const DEFAULT_THEME: Theme = "dark";

export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): ThemeStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

/** Read the stored theme, tolerating missing or corrupt values. */
export function getStoredTheme(storage: ThemeStorage | null = defaultStorage()): Theme | null {
  if (!storage) {
    return null;
  }
  let raw: string | null;
  try {
    raw = storage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  if (isTheme(raw)) {
    return raw;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && "theme" in parsed) {
      const theme = (parsed as { theme: unknown }).theme;
      return isTheme(theme) ? theme : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Persist the theme choice; storage failures never break the UI. */
export function storeTheme(theme: Theme, storage: ThemeStorage | null = defaultStorage()): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(THEME_STORAGE_KEY, JSON.stringify({ theme }));
  } catch {
    // Private mode / quota / unavailable storage: keep the in-memory choice.
  }
}

/** Stored choice wins; otherwise dark. */
export function resolveInitialTheme(storage: ThemeStorage | null = defaultStorage()): Theme {
  return getStoredTheme(storage) ?? DEFAULT_THEME;
}

/** Apply the theme via the data-theme attribute on <html> (see tokens.css). */
export function applyTheme(theme: Theme): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
  }
}

/** Resolve, apply, and return the initial theme. Call once before mount. */
export function initTheme(storage: ThemeStorage | null = defaultStorage()): Theme {
  const theme = resolveInitialTheme(storage);
  applyTheme(theme);
  return theme;
}
