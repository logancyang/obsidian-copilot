import { SearchBoostModal } from "@/miyo/SearchBoostModal";
import type { App } from "obsidian";
import { fireEvent, render, screen } from "@testing-library/react";
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1143";
describe("SearchBoostModal", () => {
  describe("SearchBoostModal", () => {
    describe("renderContent()", () => {
      it(`discloses what goes to Brevilabs before a Plus user explicitly enables scoring (${ISSUE})`, () => {
        const enable = jest.fn(),
          close = jest.fn();
        const modal = new SearchBoostModal({} as App, true, enable);
        render(modal["renderContent"](close));
        expect(
          screen.getByText(
            /Your search text, file details, and note excerpts are sent to Brevilabs/
          )
        ).toBeTruthy();
        expect(
          screen.getByText("Select the AI boost badge in search to turn it off at any time.")
        ).toBeTruthy();
        expect(screen.queryByText("What leaves your device")).toBeNull();
        expect(screen.queryByText("AI boost for Copilot Plus")).toBeNull();
        expect(
          screen.getByRole("link", { name: "Learn what gets shared" }).getAttribute("href")
        ).toBe("https://docs.obsidiancopilot.com/copilot-search/#what-gets-shared");
        expect(enable).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Turn on AI boost" }));
        expect(close).toHaveBeenCalled();
        expect(enable).toHaveBeenCalledTimes(1);
      });
    });
  });
});
