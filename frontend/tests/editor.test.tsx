// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../src/App";
import { initial, serialize, split, restore } from "../src/model";
import { keyboard } from "../src/telegram";
import { draw } from "../src/rendering/draw";

it("normalizes words and validates byte length before sending", () => {
  expect(split("  привет\nмир\u00a0снова е\u0308!")).toEqual([
    "привет",
    "мир",
    "снова",
    "ё!",
  ]);
  expect(JSON.parse(serialize(initial))).toEqual(initial);
  expect(() => serialize({ ...initial, text: "я".repeat(2000) })).toThrow(
    "4096",
  );
  expect(() => serialize({ ...initial, text: "а ".repeat(13) })).toThrow("12");
  expect(() => serialize({ ...initial, text: "a".repeat(33) })).toThrow("32");
  expect(() =>
    serialize({ ...initial, animation: { ...initial.animation, fps: 31 } }),
  ).toThrow();
  expect(() =>
    serialize({ ...initial, action: "other" } as unknown as typeof initial),
  ).toThrow();
  expect(() =>
    serialize({ ...initial, style: { ...initial.style, padding: -1 } }),
  ).toThrow();
});
it("only enables sendData for a keyboard launch", () => {
  const app = {
    ready: vi.fn(),
    expand: vi.fn(),
    platform: "ios",
    initData: "",
    sendData: vi.fn(),
  };
  const url = new URL("https://example.org/?launch=keyboard");
  expect(keyboard(undefined, url)).toBeUndefined();
  expect(keyboard(app, new URL("https://example.org"))).toBeUndefined();
  expect(keyboard({ ...app, initData: "query_id=abc" }, url)).toBeUndefined();
  expect(keyboard({ ...app, platform: "unknown" }, url)).toBeUndefined();
  keyboard(app, url)?.sendData(serialize(initial));
  expect(app.sendData).toHaveBeenCalledWith(JSON.stringify(initial));
});
it("renders outlined Cyrillic text", () => {
  const ctx = {
    canvas: { width: 400 },
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    measureText: () => ({
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 2,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: 20,
    }),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    strokeText: vi.fn(),
    fillText: vi.fn(),
  };
  draw(
    ctx as unknown as CanvasRenderingContext2D,
    "да!",
    initial.style,
    initial.animation,
    0,
  );
  expect(ctx.fillText).toHaveBeenCalledWith(
    "ДА!",
    expect.any(Number),
    expect.any(Number),
  );
  expect(ctx.strokeText).toHaveBeenCalled();
});
it("updates previews and persists style without saving the phrase", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(() => root.render(<App />));
  expect(host.querySelectorAll("canvas")).toHaveLength(6);
  expect(host.querySelector("button.create")?.hasAttribute("disabled")).toBe(
    true,
  );
  await act(() =>
    host.querySelectorAll<HTMLButtonElement>(".grid button")[1].click(),
  );
  expect(restore().style.font).toBe("rubik");
  await act(() =>
    host.querySelector<HTMLButtonElement>('[aria-label="Clear"]')!.click(),
  );
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Enter");
  expect(host.querySelectorAll("canvas")).toHaveLength(0);
  await act(() => root.unmount());
});

it("switches languages without replacing text and remembers the preference", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(() => root.render(<App />));
  const picker = host.querySelector<HTMLSelectElement>(".language")!;
  for (const [code, create] of [
    ["ru", "Создать эмодзи"],
    ["uk", "Створити емодзі"],
    ["en", "Create emoji"],
  ]) {
    await act(() => {
      picker.value = code;
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(document.documentElement.lang).toBe(code);
    expect(host.querySelector(".create")?.textContent).toContain(create);
    expect(host.querySelector("textarea")?.value).toBe(initial.text);
    expect(localStorage.getItem("popglyph-language")).toBe(code);
  }
  await act(() => root.unmount());
});
