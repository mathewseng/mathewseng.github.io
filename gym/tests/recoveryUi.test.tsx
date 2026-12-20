import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../src/App";
import { STORAGE_KEY } from "../src/lib/storage";
import { HashRouter } from "../src/router";

const raw = ' { "notes": ["synthetic Ω recovery fixture" ';

function openSettings() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  window.location.hash = "#/settings";
  localStorage.setItem(STORAGE_KEY, raw);
  render(
    <HashRouter>
      <App />
    </HashRouter>,
  );
  return screen.findByText("Local data needs attention");
}

afterEach(() => {
  cleanup();
  localStorage.removeItem(STORAGE_KEY);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

describe("Settings recovery flow", () => {
  it("locks settings and downloads the unmodified browser text", async () => {
    const user = userEvent.setup();
    const captured: unknown[][] = [];
    vi.stubGlobal(
      "Blob",
      class {
        constructor(parts: unknown[]) {
          captured.push(parts);
        }
      },
    );
    const url = vi.fn(() => "blob:synthetic");
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: url });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    try {
      await openSettings();
      expect(screen.getByRole("button", { name: /save preference/i })).toBeDisabled();
      await user.click(
        screen.getByRole("button", { name: /download original browser data/i }),
      );
      expect(captured).toEqual([[raw]]);
      expect(click).toHaveBeenCalledOnce();
      expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    } finally {
      Reflect.deleteProperty(URL, "createObjectURL");
      Reflect.deleteProperty(URL, "revokeObjectURL");
    }
  });

  it("only clears after confirmation and re-enables normal saves", async () => {
    const user = userEvent.setup();
    await openSettings();
    await user.click(screen.getByRole("button", { name: /^clear local data$/i }));
    const first = await screen.findByRole("dialog");
    await user.click(within(first).getByRole("button", { name: /cancel/i }));
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    await user.click(screen.getByRole("button", { name: /^clear local data$/i }));
    const second = await screen.findByRole("dialog");
    await user.click(within(second).getByRole("button", { name: /^clear local data$/i }));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.queryByText("Local data needs attention")).not.toBeInTheDocument();
    const save = screen.getByRole("button", { name: /save preference/i });
    expect(save).toBeEnabled();
    await user.click(save);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"settings"');
  });
});
