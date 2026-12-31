import {
  PlusToolsUpdateContent,
  PlusToolsUpdateModal,
} from "@/components/modals/PlusToolsUpdateModal";
import { ReactModal } from "@/components/modals/ReactModal";
import type { PlusToolSetting } from "@/settings/migrations/plusToolsMigration";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { App } from "obsidian";
import React from "react";

const ISSUE_1195 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1195";

function renderContent(
  switches: Record<PlusToolSetting, boolean>,
  turnedOn: readonly PlusToolSetting[]
) {
  const onClose = jest.fn();
  const onOpenPlusSettings = jest.fn();
  render(
    <PlusToolsUpdateContent
      switches={switches}
      turnedOn={turnedOn}
      onClose={onClose}
      onOpenPlusSettings={onOpenPlusSettings}
    />
  );
  return { onClose, onOpenPlusSettings };
}

function toolStates(): Record<string, string | null> {
  const definitions = screen.getAllByRole("definition");
  return Object.fromEntries(
    screen
      .getAllByRole("term")
      .map((term, index): [string, string | null] => [
        term.textContent ?? "",
        definitions[index].textContent,
      ])
  );
}

describe("PlusToolsUpdateModal", () => {
  describe("PlusToolsUpdateContent()", () => {
    it(`tells the user the Plus tools are no longer skills and moved to the Plus tab, and lists each tool's state as text (${ISSUE_1195})`, () => {
      renderContent({ premiumWebSearch: true, youtubeTranscripts: true, xPosts: false }, [
        "premiumWebSearch",
      ]);

      expect(
        screen.getByRole("heading", { name: "Your Plus tools now work in every agent" })
      ).toBeTruthy();
      expect(
        screen.getByText(
          "Premium web search, YouTube and X are no longer skills. Their settings have moved to the Plus tab."
        )
      ).toBeTruthy();
      expect(toolStates()).toEqual({
        "Premium web search": "Now on",
        YouTube: "On",
        X: "Off, as you set it",
      });
      expect(screen.queryByRole("switch")).toBeNull();
    });

    it(`shows On for every tool when the update turned nothing on (${ISSUE_1195})`, () => {
      renderContent({ premiumWebSearch: true, youtubeTranscripts: true, xPosts: true }, []);

      expect(toolStates()).toEqual({ "Premium web search": "On", YouTube: "On", X: "On" });
    });

    it(`reports a tool the update turned on but that is now off as off (${ISSUE_1195})`, () => {
      renderContent({ premiumWebSearch: false, youtubeTranscripts: true, xPosts: true }, [
        "premiumWebSearch",
      ]);

      expect(toolStates()["Premium web search"]).toBe("Off, as you set it");
    });

    it(`closes from Got it without opening settings (${ISSUE_1195})`, () => {
      const { onClose, onOpenPlusSettings } = renderContent(
        { premiumWebSearch: true, youtubeTranscripts: true, xPosts: true },
        []
      );

      fireEvent.click(screen.getByRole("button", { name: "Got it" }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onOpenPlusSettings).not.toHaveBeenCalled();
    });

    it(`opens the Plus tab from Change them in Plus settings and closes (${ISSUE_1195})`, () => {
      const { onClose, onOpenPlusSettings } = renderContent(
        { premiumWebSearch: true, youtubeTranscripts: true, xPosts: true },
        []
      );

      fireEvent.click(screen.getByRole("button", { name: "Change them in Plus settings" }));

      expect(onOpenPlusSettings).toHaveBeenCalledWith(window);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("PlusToolsUpdateModal", () => {
    describe("onOpen()", () => {
      it(`shows the switches and record it was opened with, and closes from Got it (${ISSUE_1195})`, () => {
        const onOpenPlusSettings = jest.fn();
        const modal = new PlusToolsUpdateModal(
          new App(),
          { premiumWebSearch: true, youtubeTranscripts: false, xPosts: true },
          ["premiumWebSearch", "xPosts"],
          onOpenPlusSettings
        );
        modal.contentEl.empty = () => modal.contentEl.replaceChildren();
        document.body.appendChild(modal.containerEl);

        act(() => {
          ReactModal.prototype.onOpen.call(modal);
        });

        expect(toolStates()).toEqual({
          "Premium web search": "Now on",
          YouTube: "Off, as you set it",
          X: "Now on",
        });
        fireEvent.click(screen.getByRole("button", { name: "Got it" }));
        expect(modal.close).toHaveBeenCalledTimes(1);
        expect(onOpenPlusSettings).not.toHaveBeenCalled();
        act(() => {
          ReactModal.prototype.onClose.call(modal);
        });
        modal.containerEl.remove();
      });
    });
  });
});
