import {
  CopilotPlusWelcomeModal,
  CopilotPlusWelcomeModalContent,
  type CopilotPlusWelcomeModalContentProps,
} from "./CopilotPlusWelcomeModal";
import { ReactModal } from "@/components/modals/ReactModal";
import { getSettings, resetSettings, setSettings } from "@/settings/model";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

const ISSUE_1195 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1195";
const EVERY_PLAN_ITEM = [
  "Premium models, with no API keys to set up",
  "Copilot Teammates, an AI team that takes on tasks with you",
  "Connectors, to Notion, Linear, Jira and 30+ more apps",
  "Premium web search, YouTube, X and OpenArtifacts, in every agent, Codex included",
  "AI boost search and AI chat status, to find the right notes and the chats that need you",
];

function renderContent(overrides: Partial<CopilotPlusWelcomeModalContentProps> = {}) {
  const props: CopilotPlusWelcomeModalContentProps = {
    everythingOn: true,
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
    ...overrides,
  };
  return { ...render(<CopilotPlusWelcomeModalContent {...props} />), props };
}

function planItems(): (string | null)[] {
  return screen.getAllByRole("listitem").map((item) => item.textContent);
}

describe("CopilotPlusWelcomeModal", () => {
  describe("CopilotPlusWelcomeModalContent()", () => {
    it(`welcomes the user and lists everything every paid plan includes, paid features first (${ISSUE_1195})`, () => {
      renderContent();

      expect(screen.getByRole("heading", { name: "Welcome to Copilot Plus" })).toBeTruthy();
      expect(screen.getByText("Thanks for purchasing! Your plan includes:")).toBeTruthy();
      expect(planItems()).toEqual(EVERY_PLAN_ITEM);
    });

    it(`opens the Plus tab from its link and closes when the dialog sits elsewhere in settings (${ISSUE_1195})`, () => {
      const onOpenPlusTab = jest.fn();
      const { props, container } = renderContent({ onOpenPlusTab });

      expect(container.textContent).toContain(
        "Everything is on. Each one has its own switch on the Plus tab."
      );
      fireEvent.click(screen.getByRole("button", { name: "the Plus tab" }));

      expect(onOpenPlusTab).toHaveBeenCalledTimes(1);
      expect(props.onCancel).toHaveBeenCalledTimes(1);
      expect(props.onConfirm).not.toHaveBeenCalled();
    });

    it(`says the switches are on this tab, with no link, when the dialog sits over the Plus tab (${ISSUE_1195})`, () => {
      const { container } = renderContent();

      expect(container.textContent).toContain(
        "Everything is on. Each one has its own switch on this tab."
      );
      expect(screen.queryByRole("button", { name: "the Plus tab" })).toBeNull();
    });

    it(`drops "Everything is on." and still points to the switches when a Plus switch is off (${ISSUE_1195})`, () => {
      const { container } = renderContent({ everythingOn: false, onOpenPlusTab: jest.fn() });

      expect(container.textContent).not.toContain("Everything is on.");
      expect(container.textContent).toContain("Each one has its own switch on the Plus tab.");
    });

    it(`asks whether to make Copilot Plus Flash the default model for new chats (${ISSUE_1195})`, () => {
      renderContent();

      expect(screen.getByText("Use Copilot Plus Flash as your default model?")).toBeTruthy();
      expect(
        screen.getByText("New chats start with it. You can pick another model in any chat.")
      ).toBeTruthy();
    });

    it("promises no capability a lower paid tier may not have", () => {
      const { container } = renderContent();

      expect(container.textContent).not.toMatch(/multi-agent|full power|full potential/i);
    });

    it("offers to apply no mode, no embedding model, and no vault rebuild", () => {
      const { container } = renderContent();

      expect(container.textContent).not.toMatch(/default mode\b|embedding model:|rebuild/i);
    });

    it("confirms on Apply now and declines on Apply later, never both", () => {
      const onConfirm = jest.fn();
      const onCancel = jest.fn();
      renderContent({ onConfirm, onCancel });

      fireEvent.click(screen.getByRole("button", { name: "Apply now" }));
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onCancel).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Apply later" }));
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });

  describe("CopilotPlusWelcomeModal", () => {
    describe("onOpen()", () => {
      it(`lists every paid feature and opens the Plus tab it was given from its link (${ISSUE_1195})`, () => {
        const onOpenPlusTab = jest.fn();
        const modal = new CopilotPlusWelcomeModal({} as App, onOpenPlusTab);
        modal.contentEl.empty = () => modal.contentEl.replaceChildren();
        document.body.appendChild(modal.contentEl);

        act(() => {
          ReactModal.prototype.onOpen.call(modal);
        });

        expect(planItems()).toEqual(EVERY_PLAN_ITEM);
        fireEvent.click(screen.getByRole("button", { name: "the Plus tab" }));
        expect(onOpenPlusTab).toHaveBeenCalledTimes(1);
        act(() => {
          ReactModal.prototype.onClose.call(modal);
        });
        modal.contentEl.remove();
      });

      it(`says everything is on only while every saved Plus switch is on, leaving the switches as saved (${ISSUE_1195})`, () => {
        const textWith = (update: Parameters<typeof setSettings>[0]) => {
          setSettings(update);
          const modal = new CopilotPlusWelcomeModal({} as App);
          modal.contentEl.empty = () => modal.contentEl.replaceChildren();
          act(() => {
            ReactModal.prototype.onOpen.call(modal);
          });
          const text = modal.contentEl.textContent;
          act(() => {
            ReactModal.prototype.onClose.call(modal);
          });
          return text;
        };

        expect(textWith({})).toContain("Everything is on. Each one has its own switch");
        expect(textWith({ xPosts: false })).not.toContain("Everything is on.");
        expect(textWith({ xPosts: false })).toContain("Each one has its own switch on this tab.");
        expect(getSettings().xPosts).toBe(false);
        resetSettings();
      });
    });
  });
});
