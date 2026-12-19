import React from "react";
import { act, render } from "@testing-library/react";
import { ScrollArea } from "@/components/ui/scroll-area";

function strandThumbLatch(body: HTMLElement = document.body): void {
  // Simulates the dependency's save/restore latch leaving "none" inline on
  // the body after a failed thumb drag. The dependency writes through the
  // camelCase webkitUserSelect setter, so the fixture seeds the same way:
  // an undashed setProperty("webkit-user-select", …) is a jsdom-only
  // fiction that Chromium ignores, so it would never reproduce the real
  // latch.
  // https://github.com/logancyang/obsidian-copilot/issues/5037
  // eslint-disable-next-line obsidianmd/no-static-styles-assignment -- the test reproduces an inline style written by the dependency, not app styling
  body.style.webkitUserSelect = "none";
}

describe("ScrollArea", () => {
  beforeEach(() => {
    window.ResizeObserver = jest.fn(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
  });

  afterEach(() => {
    // eslint-disable-next-line obsidianmd/no-static-styles-assignment -- test cleanup of the fixture's inline latch
    document.body.style.webkitUserSelect = "";
  });

  it("clears a stale inline webkitUserSelect on the body at the end of any pointer gesture (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    render(<ScrollArea>content</ScrollArea>);

    strandThumbLatch();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });

    expect(document.body.style.webkitUserSelect).toBe("");
  });

  it("leaves the inline value alone while the gesture is in flight (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    render(<ScrollArea>content</ScrollArea>);

    strandThumbLatch();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointermove", { bubbles: true }));
    });

    expect(document.body.style.webkitUserSelect).toBe("none");
  });

  it("clears the inline value on pointercancel too (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    render(<ScrollArea>content</ScrollArea>);

    strandThumbLatch();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    });

    expect(document.body.style.webkitUserSelect).toBe("");
  });

  it("clears the latch in the document the component mounted in, not the main window's (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    // Popovers render into another window's document through the portal
    // containers, so the sweep must bind where the component actually mounts:
    // a gesture ending in that document never reaches a listener on the
    // module realm's global document.
    // https://github.com/logancyang/obsidian-copilot/issues/5037
    const popoutDocument = document.implementation.createHTMLDocument("Popout");
    const popoutContainer = popoutDocument.createElement("div");
    popoutDocument.body.appendChild(popoutContainer);
    strandThumbLatch(popoutDocument.body);

    render(<ScrollArea>content</ScrollArea>, { container: popoutContainer });

    act(() => {
      popoutDocument.body.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });

    expect(popoutDocument.body.style.webkitUserSelect).toBe("");
    expect(document.body.style.webkitUserSelect).toBe("");
  });
});
