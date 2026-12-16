import { ChatTabsOnboardingContent } from "@/components/modals/ChatTabsOnboardingModal";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock("obsidian", () => ({ App: class {}, Modal: class {} }));

const ISSUE_1164 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1164";

function renderContent(dark = false) {
  const onClose = jest.fn();
  const onTurnOnTabs = jest.fn();
  render(<ChatTabsOnboardingContent dark={dark} onClose={onClose} onTurnOnTabs={onTurnOnTabs} />);
  return { onClose, onTurnOnTabs };
}

describe("ChatTabsOnboardingModal", () => {
  describe("ChatTabsOnboardingContent()", () => {
    it(`tells the user chat tabs are gone and shows the Chats list in the Obsidian theme's colors (${ISSUE_1164})`, () => {
      renderContent(true);

      expect(
        screen.getByRole("heading", { name: "Chat tabs are gone. You won’t need them." })
      ).toBeTruthy();
      const image = screen.getByRole("img", { name: "The Chats list at the top of a chat" });
      expect(image.getAttribute("src")).toContain("chats-dark");
    });

    it(`closes from Got it without opening settings (${ISSUE_1164})`, () => {
      const { onClose, onTurnOnTabs } = renderContent();

      fireEvent.click(screen.getByRole("button", { name: "Got it" }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onTurnOnTabs).not.toHaveBeenCalled();
    });

    it(`opens the tab setting from Prefer tabs? Turn them on and closes (${ISSUE_1164})`, () => {
      const { onClose, onTurnOnTabs } = renderContent();

      fireEvent.click(screen.getByRole("button", { name: "Prefer tabs? Turn them on" }));

      expect(onTurnOnTabs).toHaveBeenCalledWith(window);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it(`drops the picture and keeps the text when it cannot load, as offline (${ISSUE_1164})`, () => {
      renderContent();

      fireEvent.error(screen.getByRole("img"));

      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.getByRole("heading")).toBeTruthy();
    });
  });
});
