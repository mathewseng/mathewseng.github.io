import { describe, expect, it } from "vitest";

import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  clearLocalData,
  createEmptyAppData,
  exportDataAsJson,
  importDataFromJson,
  loadAppDataWithStatus,
  saveAppData,
  updateSettings,
} from "../src/lib/storage";

const valid = createEmptyAppData();
const fixtures = [
  ["malformed JSON", ' { "notes": ["synthetic Ω recovery fixture" '],
  ["newer schema", JSON.stringify({ ...valid, schemaVersion: SCHEMA_VERSION + 1 })],
] as const;

describe("unreadable local data recovery", () => {
  it.each(fixtures)("preserves %s after an ordinary save", (_, raw) => {
    const storage = new Map([[STORAGE_KEY, raw]]);
    const adapter = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    };
    expect(loadAppDataWithStatus(adapter).recoveredFromInvalidData).toBe(true);
    expect(() => updateSettings({ theme: "dark" }, adapter)).toThrow(/unreadable/i);
    expect(adapter.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("preserves the original on invalid import and allows a validated restore", () => {
    const raw = fixtures[0][1];
    localStorage.setItem(STORAGE_KEY, raw);
    expect(() => importDataFromJson("[")).toThrow();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    importDataFromJson(exportDataAsJson({ ...valid, settings: { theme: "dark" } }));
    expect(loadAppDataWithStatus()).toMatchObject({
      recoveredFromInvalidData: false,
      data: { settings: { theme: "dark" } },
    });
    saveAppData({ ...valid, settings: { theme: "light" } });
    expect(loadAppDataWithStatus().data.settings.theme).toBe("light");
  });

  it("preserves the original if a validated restore cannot be written", () => {
    const raw = fixtures[0][1];
    const adapter = {
      getItem: () => raw,
      setItem: () => {
        throw new Error("Quota exceeded");
      },
      removeItem: () => {
        throw new Error("Unexpected removal");
      },
    };
    expect(() => importDataFromJson(exportDataAsJson(valid), adapter)).toThrow(/quota/i);
    expect(adapter.getItem()).toBe(raw);
  });

  it("allows a deliberate reset followed by new saves", () => {
    localStorage.setItem(STORAGE_KEY, fixtures[1][1]);
    clearLocalData();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadAppDataWithStatus().recoveredFromInvalidData).toBe(false);
    expect(() => saveAppData(valid)).not.toThrow();
  });
});
