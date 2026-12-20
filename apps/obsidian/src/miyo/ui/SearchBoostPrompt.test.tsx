import { SearchBoostPrompt } from "@/miyo/ui/SearchBoostPrompt";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1143";
describe("SearchBoostPrompt", () => {
  describe("SearchBoostPrompt()", () => {
    it.each([false, true])(
      `shows relevance percentages only on the boosted side before opting in (Plus: %s) (${ISSUE})`,
      (plus) => {
        const enable = jest.fn();
        render(<SearchBoostPrompt plus={plus} onEnable={enable} onClose={jest.fn()} />);
        const example = within(screen.getByRole("figure"));
        expect(example.queryByText("Example")).toBeNull();
        expect(example.getByText("When do we launch?")).toBeTruthy();
        const before = example.getByRole("list", { name: "Before" });
        const boosted = example.getByRole("list", { name: "AI boost" });
        expect(
          within(before)
            .getAllByRole("listitem")
            .map((row) => row.textContent)
        ).toEqual(["Launch ideas", "Launch video", "Release dates"]);
        expect(
          within(boosted)
            .getAllByRole("listitem")
            .map((row) => row.textContent)
        ).toEqual(["Release dates96%", "Launch ideas64%", "Launch video28%"]);
        expect(enable).not.toHaveBeenCalled();
      }
    );

    it.each([false, true])(
      `ends the instructions with a data retention note before the actions (Plus: %s) (${ISSUE})`,
      (plus) => {
        render(<SearchBoostPrompt plus={plus} onEnable={jest.fn()} onClose={jest.fn()} />);
        const instructions = screen.getByText(/Select the AI boost badge/);
        const note = screen.getByRole("note");
        const keepOff = screen.getByRole("button", { name: "Keep off" });
        expect(instructions.compareDocumentPosition(note)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(note.compareDocumentPosition(keepOff)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(note.textContent).toContain(
          "Your search text, file details, and note excerpts are sent to Brevilabs for scoring. We don’t retain this data."
        );
        expect(within(note).getByRole("link", { name: "Learn what gets shared" })).toBeTruthy();
      }
    );

    it(`offers an upgrade without a way to submit note data for free users (${ISSUE})`, () => {
      const onEnable = jest.fn(),
        onClose = jest.fn();
      render(<SearchBoostPrompt plus={false} onEnable={onEnable} onClose={onClose} />);
      expect(screen.getByRole("link", { name: "Upgrade to Plus" }).getAttribute("href")).toContain(
        "/pricing"
      );
      expect(screen.queryByRole("button", { name: "Turn on AI boost" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Keep off" }));
      expect(onClose).toHaveBeenCalled();
      expect(onEnable).not.toHaveBeenCalled();
    });
  });
});
