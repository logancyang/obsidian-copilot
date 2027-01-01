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

  it("clears the realm-global latch the dependency writes when the gesture ends in a popout (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    // The dependency latches the bare realm global's body (dist index.mjs
    // L506-507/L518), not the mounted document's. A view popped out into
    // another window mounts in that window's document, but the latch is still
    // on the realm global, so a sweep that only clears the mounted document
    // strands it. The sweep binds where the component mounts (so a popout
    // gesture reaches it) and clears the realm global too. jsdom's second
    // Document leaves the global `document` unchanged, reproducing the split,
    // so strand both the mounted document's body and the realm global's.
    // https://github.com/logancyang/obsidian-copilot/issues/5037
    const popoutDocument = document.implementation.createHTMLDocument("Popout");
    const popoutContainer = popoutDocument.createElement("div");
    popoutDocument.body.appendChild(popoutContainer);
    strandThumbLatch(popoutDocument.body);
    strandThumbLatch();

    render(<ScrollArea>content</ScrollArea>, { container: popoutContainer });

    act(() => {
      popoutDocument.body.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });

    expect(popoutDocument.body.style.webkitUserSelect).toBe("");
    expect(document.body.style.webkitUserSelect).toBe("");
  });

  it("leaves a non-stranded inline value on the body alone (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    // The sweep gates on the exact stranded value ("none"): it clears "none"
    // wherever it is found and leaves every other (non-"none") inline value
    // untouched, so the clear never clobbers what it did not strand.
    // https://github.com/logancyang/obsidian-copilot/issues/5037
    render(<ScrollArea>content</ScrollArea>);

    // eslint-disable-next-line obsidianmd/no-static-styles-assignment -- seeds a non-Radix inline value another actor might hold
    document.body.style.webkitUserSelect = "text";

    act(() => {
      document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });

    expect(document.body.style.webkitUserSelect).toBe("text");
  });
});
