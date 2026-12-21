import { beforeEach, describe, expect, it } from "vitest";
import {
  getStoredTheme,
  resolveInitialTheme,
  storeTheme,
  THEME_STORAGE_KEY,
  type ThemeStorage,
} from "./theme.ts";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("theme persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("round-trips a stored choice under the separate ui-preferences key", () => {
    const storage = memoryStorage();
    storeTheme("light", storage);

    expect(storage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify({ theme: "light" }));
    expect(getStoredTheme(storage)).toBe("light");
    expect(resolveInitialTheme(storage)).toBe("light");
  });

  it("accepts a plain stored string", () => {
    expect(getStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: "dark" }))).toBe("dark");
  });

  it("defaults to dark with no stored choice", () => {
    expect(resolveInitialTheme(memoryStorage())).toBe("dark");
    expect(resolveInitialTheme(null)).toBe("dark");
  });

  it("tolerates corrupt stored values by falling back to dark", () => {
    for (const raw of ["not json{{{", '{"theme":"blue"}', '{"other":1}', "sepia", "42"]) {
      const storage = memoryStorage({ [THEME_STORAGE_KEY]: raw });
      expect(getStoredTheme(storage), raw).toBeNull();
      expect(resolveInitialTheme(storage), raw).toBe("dark");
    }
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
    expect(resolveInitialTheme(throwing)).toBe("dark");
    expect(() => storeTheme("light", throwing)).not.toThrow();
  });
});
