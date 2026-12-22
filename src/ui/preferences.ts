/**
 * UI preferences for the Settings screen (S13): theme, reduced motion, text
 * size, and high contrast.
 *
 * Stored under the same "ui-preferences" key as the theme toggle, as one JSON
 * object. Legacy theme-only saves (a plain "dark"/"light" string or
 * {"theme":"dark"}) still load: missing fields fall back to the defaults.
 * Storage failures never break the UI.
 */

import {
  DEFAULT_THEME,
  getStoredTheme,
  THEME_STORAGE_KEY,
  type Theme,
  type ThemeStorage,
} from "./theme.ts";

export type ReducedMotion = "system" | "on" | "off";
export type TextSize = "comfortable" | "large";

export interface Preferences {
  theme: Theme;
  reducedMotion: ReducedMotion;
  textSize: TextSize;
  highContrast: boolean;
}

/** The Settings preferences share the theme's storage key. */
export const PREFERENCES_STORAGE_KEY = THEME_STORAGE_KEY;

export const DEFAULT_PREFERENCES: Preferences = {
  theme: DEFAULT_THEME,
  reducedMotion: "system",
  textSize: "comfortable",
  highContrast: false,
};

function defaultStorage(): ThemeStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isReducedMotion(value: unknown): value is ReducedMotion {
  return value === "system" || value === "on" || value === "off";
}

function isTextSize(value: unknown): value is TextSize {
  return value === "comfortable" || value === "large";
}

/**
 * The stored JSON object, or null when nothing usable is saved. A legacy
 * plain theme string is treated as { theme }.
 */
function readStoredRecord(storage: ThemeStorage | null): Record<string, unknown> | null {
  if (!storage) {
    return null;
  }
  let raw: string | null;
  try {
    raw = storage.getItem(PREFERENCES_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  // Legacy theme.ts could store the bare string, not JSON.
  if (raw === "dark" || raw === "light") {
    return { theme: raw };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === "dark" || parsed === "light") {
      return { theme: parsed };
    }
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

/** Read preferences, tolerating missing, legacy, or corrupt values per field. */
export function readPreferences(storage: ThemeStorage | null = defaultStorage()): Preferences {
  const record = readStoredRecord(storage);
  const reducedMotion = record?.reducedMotion;
  const textSize = record?.textSize;
  const highContrast = record?.highContrast;
  return {
    theme: getStoredTheme(storage) ?? DEFAULT_THEME,
    reducedMotion: isReducedMotion(reducedMotion)
      ? reducedMotion
      : DEFAULT_PREFERENCES.reducedMotion,
    textSize: isTextSize(textSize) ? textSize : DEFAULT_PREFERENCES.textSize,
    highContrast:
      typeof highContrast === "boolean" ? highContrast : DEFAULT_PREFERENCES.highContrast,
  };
}

/** Persist a complete preference set. */
export function savePreferences(
  preferences: Preferences,
  storage: ThemeStorage | null = defaultStorage(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Private mode / quota / unavailable storage: keep the in-memory choice.
  }
}

/**
 * Merge one change into the stored object (other preferences and unknown keys
 * survive), write it, and return the resolved preferences. On a first theme
 * save this keeps the legacy {"theme":"..."} shape that theme.ts understands.
 */
export function patchPreferences(
  patch: Partial<Preferences>,
  storage: ThemeStorage | null = defaultStorage(),
): Preferences {
  const current = readPreferences(storage);
  const next: Preferences = {
    theme: patch.theme ?? current.theme,
    reducedMotion: patch.reducedMotion ?? current.reducedMotion,
    textSize: patch.textSize ?? current.textSize,
    highContrast: patch.highContrast ?? current.highContrast,
  };
  const record = readStoredRecord(storage);
  if (storage) {
    try {
      storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ ...(record ?? {}), ...patch }));
    } catch {
      // Storage unavailable: the caller still applies the in-memory choice.
    }
  }
  return next;
}

/** Apply preferences as data attributes on <html> (see tokens.css / app.css). */
export function applyPreferences(
  preferences: Preferences = DEFAULT_PREFERENCES,
  root: HTMLElement | null = typeof document === "undefined" ? null : document.documentElement,
): void {
  if (!root) {
    return;
  }
  root.dataset.theme = preferences.theme;
  root.dataset.motion = preferences.reducedMotion;
  root.dataset.textSize = preferences.textSize;
  root.dataset.contrast = preferences.highContrast ? "high" : "normal";
}

/** Resolve, apply, and return preferences. Call once before mount. */
export function initPreferences(
  storage: ThemeStorage | null = defaultStorage(),
  root: HTMLElement | null = typeof document === "undefined" ? null : document.documentElement,
): Preferences {
  const preferences = readPreferences(storage);
  applyPreferences(preferences, root);
  return preferences;
}
