import { act } from "@testing-library/react";
import type { EditorView } from "@codemirror/view";
import type { Editor } from "obsidian";
import { getDefaultPanelWidth, QuickAskOverlay } from "@/components/quick-ask/QuickAskOverlay";
import { QuickAskPanel } from "./QuickAskPanel";
import type { QuickAskHost, QuickAskPanelProps } from "./types";
import type { ReplaceGuard } from "@/editor/replaceGuard";

jest.mock("./QuickAskPanel", () => ({
  QuickAskPanel: jest.fn(() => null),
}));

const panelMock = QuickAskPanel as unknown as jest.Mock;
const mounted: QuickAskOverlay[] = [];
const originalRaf = window.requestAnimationFrame;
const originalCancelRaf = window.cancelAnimationFrame;

function latestPanelProps(): QuickAskPanelProps {
  const calls = panelMock.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1][0] as QuickAskPanelProps;
}

function pointerEvent(target: EventTarget, type: string, pointerId: number): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  act(() => {
    target.dispatchEvent(event);
  });
}

function mountOverlay(): QuickAskOverlay {
  const hostEl = document.createElement("div");
  document.body.appendChild(hostEl);
  const overlay = new QuickAskOverlay({
    host: { app: {} } as unknown as QuickAskHost,
    editor: {} as Editor,
    view: {
      dom: hostEl,
      scrollDOM: null,
      coordsAtPos: () => null,
    } as unknown as EditorView,
    selectedText: "selected",
    selectionFrom: 0,
    selectionTo: 8,
    replaceGuard: { getRange: () => null } as unknown as ReplaceGuard,
    onClose: jest.fn(),
  });
  mounted.push(overlay);
  act(() => overlay.mount(0));
  return overlay;
}

function startResize(overlay: QuickAskOverlay, pointerId = 1): void {
  const onResizeStart = latestPanelProps().onResizeStart;
  expect(onResizeStart).toBeDefined();
  act(() => {
    onResizeStart!("right", { x: 120, y: 80, pointerId });
  });
}

function expectSuppressionOn(): void {
  expect(document.body.classList.contains("tw-select-none")).toBe(true);
  expect(document.body.classList.contains("tw-cursor-[var(--copilot-resize-cursor)]")).toBe(true);
  expect(document.body.style.getPropertyValue("--copilot-resize-cursor")).toBe("ew-resize");
}

function expectSuppressionOff(): void {
  expect(document.body.classList.contains("tw-select-none")).toBe(false);
  expect(document.body.classList.contains("tw-cursor-[var(--copilot-resize-cursor)]")).toBe(false);
  expect(document.body.style.getPropertyValue("--copilot-resize-cursor")).toBe("");
}

describe("QuickAskOverlay", () => {
  beforeEach(() => {
    panelMock.mockClear();
    window.requestAnimationFrame = jest.fn(() => 1);
    window.cancelAnimationFrame = jest.fn();
  });

  afterEach(() => {
    for (const overlay of mounted.splice(0)) {
      act(() => overlay.destroy());
    }
    document.body.classList.remove("tw-select-none", "tw-cursor-[var(--copilot-resize-cursor)]");
    document.body.setCssProps({ "--copilot-resize-cursor": "" });
    document.body.replaceChildren();
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCancelRaf;
    jest.restoreAllMocks();
  });

  describe("getDefaultPanelWidth()", () => {
    it("opens at 420px when the editor has room for it", () => {
      expect(getDefaultPanelWidth(1000)).toBe(420);
    });

    it("fills the editor width minus its 12px margins when 420px does not fit", () => {
      expect(getDefaultPanelWidth(390)).toBe(366);
    });
  });

  describe("resize gesture lifecycle", () => {
    it("clears body suppression on a mismatched pointerup without ending the resize (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
      const overlay = mountOverlay();
      startResize(overlay);
      const panelCalls = panelMock.mock.calls.length;
      expectSuppressionOn();

      pointerEvent(document, "pointerup", 2);

      expectSuppressionOff();
      expect(panelMock.mock.calls.length).toBe(panelCalls);

      pointerEvent(document, "pointerup", 1);
      expect(panelMock.mock.calls.length).toBeGreaterThan(panelCalls);
      expectSuppressionOff();
    });

    it("clears body suppression on a mismatched pointercancel without ending the resize (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
      const overlay = mountOverlay();
      startResize(overlay);
      const panelCalls = panelMock.mock.calls.length;
      expectSuppressionOn();

      pointerEvent(document, "pointercancel", 2);

      expectSuppressionOff();
      expect(panelMock.mock.calls.length).toBe(panelCalls);

      pointerEvent(document, "pointercancel", 1);
      expect(panelMock.mock.calls.length).toBeGreaterThan(panelCalls);
      expectSuppressionOff();
    });

    it("unbinds the resize sweep and listeners when destroyed mid-resize (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
      const overlay = mountOverlay();
      startResize(overlay);
      const removeListener = jest.spyOn(document, "removeEventListener");
      expectSuppressionOn();

      act(() => overlay.destroy());

      expectSuppressionOff();
      expect(removeListener).toHaveBeenCalledWith("pointermove", expect.any(Function), true);
      expect(removeListener).toHaveBeenCalledWith("pointerup", expect.any(Function), true);
      expect(removeListener).toHaveBeenCalledWith("pointercancel", expect.any(Function), true);

      // A still-bound sweep would clear this seeded suppression; its survival proves teardown unbound it. https://github.com/logancyang/obsidian-copilot/issues/5037
      document.body.classList.add("tw-select-none", "tw-cursor-[var(--copilot-resize-cursor)]");
      document.body.setCssProps({ "--copilot-resize-cursor": "ew-resize" });
      pointerEvent(document, "pointerup", 2);
      pointerEvent(document, "pointercancel", 2);

      expectSuppressionOn();
    });
  });
});
