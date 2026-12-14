import { SearchBoostModal } from "@/miyo/SearchBoostModal";
import type { App } from "obsidian";
import { fireEvent, render, screen } from "@testing-library/react";
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1143";
describe("SearchBoostModal", () => {
  describe("SearchBoostModal", () => {
    describe("renderContent()", () => {
      it(`discloses the destination and amount before a Plus user explicitly enables scoring (${ISSUE})`, () => {
        const enable = jest.fn(),
          close = jest.fn();
        const modal = new SearchBoostModal({} as App, true, enable);
        render(modal["renderContent"](close));
        expect(screen.getByText(/up to 25 files to Brevilabs/)).toBeTruthy();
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
