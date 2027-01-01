import { SearchBoostModal } from "@/miyo/SearchBoostModal";
import type { App } from "obsidian";
import { fireEvent, render, screen } from "@testing-library/react";
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1143";
describe("SearchBoostModal", () => {
  describe("SearchBoostModal", () => {
    describe("renderContent()", () => {
      it(`shows the Plus offer and closes on Keep off (${ISSUE})`, () => {
        const close = jest.fn();
        const modal = new SearchBoostModal({} as App);
        render(modal["renderContent"](close));
        expect(screen.getByRole("link", { name: "Upgrade to Plus" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Keep off" }));
        expect(close).toHaveBeenCalledTimes(1);
      });
    });
  });
});
