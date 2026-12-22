import { beforeEach, describe, expect, it } from "vitest";
import {
  applyPreferences,
  DEFAULT_PREFERENCES,
  initPreferences,
  PREFERENCES_STORAGE_KEY,
  patchPreferences,
  readPreferences,
  savePreferences,
} from "./preferences.ts";
import { THEME_STORAGE_KEY, type ThemeStorage } from "./theme.ts";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const CUSTOM = {
  theme: "light",
  reducedMotion: "on",
  textSize: "large",
  highContrast: true,
} as const;

describe("ui preferences", () => {
  beforeEach(() => {
    localStorage.clear();
    for (const attribute of ["data-theme", "data-motion", "data-text-size", "data-contrast"]) {
      document.documentElement.removeAttribute(attribute);
    }
  });

  it("defaults to dark, system motion, comfortable text and normal contrast", () => {
    expect(readPreferences(memoryStorage())).toEqual(DEFAULT_PREFERENCES);
    expect(readPreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      theme: "dark",
      reducedMotion: "system",
      textSize: "comfortable",
      highContrast: false,
    });
  });

  it("uses the theme's ui-preferences key", () => {
    expect(PREFERENCES_STORAGE_KEY).toBe(THEME_STORAGE_KEY);
    expect(THEME_STORAGE_KEY).toBe("ui-preferences");
  });

  it("round-trips every preference under the shared key", () => {
    const storage = memoryStorage();
    savePreferences(CUSTOM, storage);

    expect(storage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify(CUSTOM));
    expect(readPreferences(storage)).toEqual(CUSTOM);
  });

  it("reads legacy theme-only saves and fills the rest with defaults", () => {
    const objectSave = memoryStorage({
      [THEME_STORAGE_KEY]: JSON.stringify({ theme: "light" }),
    });
    expect(readPreferences(objectSave)).toEqual({ ...DEFAULT_PREFERENCES, theme: "light" });

    const plainSave = memoryStorage({ [THEME_STORAGE_KEY]: "dark" });
    expect(readPreferences(plainSave)).toEqual(DEFAULT_PREFERENCES);
  });

  it("preserves a legacy bare-string theme when another preference changes", () => {
    const storage = memoryStorage({ [THEME_STORAGE_KEY]: "light" });

    patchPreferences({ reducedMotion: "on" }, storage);

    expect(readPreferences(storage)).toEqual({
      ...DEFAULT_PREFERENCES,
      theme: "light",
      reducedMotion: "on",
    });
  });

  it("keeps the legacy theme-only shape on a first theme save", () => {
    const storage = memoryStorage();
    patchPreferences({ theme: "light" }, storage);

    expect(storage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify({ theme: "light" }));
    expect(readPreferences(storage)).toEqual({ ...DEFAULT_PREFERENCES, theme: "light" });
  });

  it("patches one field without dropping the others", () => {
    const storage = memoryStorage();
    savePreferences(CUSTOM, storage);

    const next = patchPreferences({ highContrast: false }, storage);

    expect(next).toEqual({ ...CUSTOM, highContrast: false });
    expect(readPreferences(storage)).toEqual({ ...CUSTOM, highContrast: false });
  });

  it("falls back per field for corrupt or unknown values", () => {
    const storage = memoryStorage({
      [THEME_STORAGE_KEY]: JSON.stringify({
        theme: "blue",
        reducedMotion: "sometimes",
        textSize: "huge",
        highContrast: "yes",
      }),
    });

    expect(readPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
  });

  it("applies and removes the attributes on <html>", () => {
    const root = document.documentElement;
    applyPreferences(CUSTOM, root);

    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.motion).toBe("on");
    expect(root.dataset.textSize).toBe("large");
    expect(root.dataset.contrast).toBe("high");

    applyPreferences(DEFAULT_PREFERENCES, root);
    expect(root.dataset.theme).toBe("dark");
    expect(root.dataset.motion).toBe("system");
    expect(root.dataset.textSize).toBe("comfortable");
    expect(root.dataset.contrast).toBe("normal");
  });

  it("initialises from storage and applies immediately", () => {
    const storage = memoryStorage({
      [THEME_STORAGE_KEY]: JSON.stringify({ theme: "light", reducedMotion: "off" }),
    });

    const preferences = initPreferences(storage, document.documentElement);

    expect(preferences).toEqual({ ...DEFAULT_PREFERENCES, theme: "light", reducedMotion: "off" });
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.motion).toBe("off");
  });

  it("tolerates storage that throws on read and write", () => {
    const throwing: ThemeStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };

    expect(readPreferences(throwing)).toEqual(DEFAULT_PREFERENCES);
    expect(() => savePreferences(CUSTOM, throwing)).not.toThrow();
    expect(patchPreferences({ textSize: "large" }, throwing)).toEqual({
      ...DEFAULT_PREFERENCES,
      textSize: "large",
    });
  });
});
