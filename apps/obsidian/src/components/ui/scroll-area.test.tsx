import React from "react";
import { act, render } from "@testing-library/react";
import { ScrollArea } from "@/components/ui/scroll-area";

function strandThumbLatch(): void {
  // Simulates the dependency's save/restore latch leaving "none" inline on
  // the body after a failed thumb drag.
  // https://github.com/logancyang/obsidian-copilot/issues/5037
  // eslint-disable-next-line obsidianmd/no-static-styles-assignment -- the test reproduces an inline style written by the dependency, not app styling
  document.body.style.setProperty("webkit-user-select", "none");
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
    document.body.style.removeProperty("webkit-user-select");
  });

  it("clears a stale inline webkitUserSelect on the body at the end of any pointer gesture (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    render(<ScrollArea>content</ScrollArea>);

    strandThumbLatch();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });

    expect(document.body.style.getPropertyValue("webkit-user-select")).toBe("");
  });

  it("leaves the inline value alone while the gesture is in flight (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    render(<ScrollArea>content</ScrollArea>);

    strandThumbLatch();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointermove", { bubbles: true }));
    });

    expect(document.body.style.getPropertyValue("webkit-user-select")).toBe("none");
  });

  it("clears the inline value on pointercancel too (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
    render(<ScrollArea>content</ScrollArea>);

    strandThumbLatch();

    act(() => {
      document.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    });

    expect(document.body.style.getPropertyValue("webkit-user-select")).toBe("");
  });
});
