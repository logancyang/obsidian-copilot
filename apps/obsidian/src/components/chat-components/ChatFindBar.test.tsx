import { ChatFindBar } from "@/components/chat-components/ChatFindBar";
import { chatFind } from "@/components/chat-components/testing/chatFindFixtures";
import type { ChatFind } from "@/hooks/useChatFind";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

function renderBar(overrides: Partial<ChatFind> = {}) {
  const find = chatFind({
    setQuery: jest.fn(),
    next: jest.fn(),
    previous: jest.fn(),
    close: jest.fn(),
    ...overrides,
  });
  const view = render(<ChatFindBar find={find} />);
  return { find, view, input: screen.getByRole("textbox", { name: "Find in chat" }) };
}

describe("ChatFindBar", () => {
  describe("ChatFindBar()", () => {
    it("shows which match is current out of how many", () => {
      renderBar({ current: 2, total: 12 });

      expect(screen.getByText("3 of 12")).toBeTruthy();
    });

    it("says there are no results and disables the arrows when nothing matches", () => {
      renderBar({ query: "parquet", current: -1, total: 0 });

      expect(screen.getByText("No results")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Next match" })).toHaveProperty("disabled", true);
      expect(screen.getByRole("button", { name: "Previous match" })).toHaveProperty(
        "disabled",
        true
      );
    });

    it("shows no count before anything is typed", () => {
      renderBar({ query: "", current: -1, total: 0 });

      expect(screen.queryByText("No results")).toBeNull();
    });

    it("focuses and selects the search text when opened and each time find is asked for again", () => {
      const { view, input, find } = renderBar({ query: "quoted" });
      expect(document.activeElement).toBe(input);

      (input as HTMLInputElement).setSelectionRange(0, 0);
      view.rerender(<ChatFindBar find={{ ...find, focusRequest: find.focusRequest + 1 }} />);

      expect((input as HTMLInputElement).selectionEnd).toBe("quoted".length);
    });

    it("searches as the user types", () => {
      const { input, find } = renderBar();

      fireEvent.change(input, { target: { value: "commas" } });

      expect(find.setQuery).toHaveBeenCalledWith("commas");
    });

    it("goes to the next match on Enter and the previous one on Shift+Enter", () => {
      const { input, find } = renderBar();

      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.keyDown(input, { key: "Enter", shiftKey: true });

      expect(find.next).toHaveBeenCalledTimes(1);
      expect(find.previous).toHaveBeenCalledTimes(1);
    });

    it("leaves Enter to the input method while the user is composing text", () => {
      const { input, find } = renderBar();

      fireEvent.keyDown(input, { key: "Enter", isComposing: true });

      expect(find.next).not.toHaveBeenCalled();
    });

    it("closes on Escape and on the close button", () => {
      const { input, find } = renderBar();

      fireEvent.keyDown(input, { key: "Escape" });
      fireEvent.click(screen.getByRole("button", { name: "Close find" }));

      expect(find.close).toHaveBeenCalledTimes(2);
    });

    it("closes on Escape after using a match button, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
      const { find } = renderBar();
      const next = screen.getByRole("button", { name: "Next match" });
      next.focus();
      fireEvent.click(next);
      fireEvent.keyDown(next, { key: "Escape" });

      expect(find.close).toHaveBeenCalledTimes(1);
    });

    it("moves between matches with the arrow buttons", () => {
      const { find } = renderBar();

      fireEvent.click(screen.getByRole("button", { name: "Next match" }));
      fireEvent.click(screen.getByRole("button", { name: "Previous match" }));

      expect(find.next).toHaveBeenCalledTimes(1);
      expect(find.previous).toHaveBeenCalledTimes(1);
    });
  });
});
