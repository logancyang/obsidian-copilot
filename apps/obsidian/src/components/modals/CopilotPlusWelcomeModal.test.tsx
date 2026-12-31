import {
  CopilotPlusWelcomeModal,
  CopilotPlusWelcomeModalContent,
  type CopilotPlusWelcomeModalContentProps,
} from "./CopilotPlusWelcomeModal";
import { ReactModal } from "@/components/modals/ReactModal";
import { hasVerifiedFeature } from "@/plusUtils";
import type { EntitlementFeature } from "@/entitlement";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

jest.mock("@/plusUtils", () => ({
  ...jest.requireActual<typeof import("@/plusUtils")>("@/plusUtils"),
  hasVerifiedFeature: jest.fn(() => false),
}));

const ISSUE_1195 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1195";
const FULL_PLAN = { teammates: true, connectors: true, aiBoost: true };

function renderContent(overrides: Partial<CopilotPlusWelcomeModalContentProps> = {}) {
  const props: CopilotPlusWelcomeModalContentProps = {
    plan: FULL_PLAN,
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
    it(`welcomes the user and lists everything a full plan includes, paid features first (${ISSUE_1195})`, () => {
      renderContent();

      expect(screen.getByRole("heading", { name: "Welcome to Copilot Plus" })).toBeTruthy();
      expect(screen.getByText("Thanks for purchasing! Your plan includes:")).toBeTruthy();
      expect(planItems()).toEqual([
        "Premium models, with no API keys to set up",
        "Copilot Teammates, an AI team that takes on tasks with you",
        "Connectors, to Notion, Linear, Jira and 30+ more apps",
        "Premium web search, YouTube, X and OpenArtifacts, in every agent, Codex included",
        "AI boost search, and chats flagged when they wait on you",
      ]);
    });

    it(`leaves out Teammates, Connectors and AI boost when the applied key does not include them (${ISSUE_1195})`, () => {
      renderContent({ plan: { teammates: false, connectors: false, aiBoost: false } });

      expect(planItems()).toEqual([
        "Premium models, with no API keys to set up",
        "Premium web search, YouTube, X and OpenArtifacts, in every agent, Codex included",
        "Chats flagged when they wait on you",
      ]);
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

    it("names the model it is offering to make the default", () => {
      renderContent();

      expect(screen.getByText("copilot-plus-flash")).toBeTruthy();
      expect(screen.getByText(/default model for chat and your agents/)).toBeTruthy();
    });

    it("promises no capability a lower paid tier may not have", () => {
      const { container } = renderContent({
        plan: { teammates: false, connectors: false, aiBoost: false },
      });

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
      it(`lists only the features the applied key includes (${ISSUE_1195})`, () => {
        const included: readonly EntitlementFeature[] = ["connectors"];
        jest
          .mocked(hasVerifiedFeature)
          .mockImplementation((feature: EntitlementFeature) => included.includes(feature));
        const modal = new CopilotPlusWelcomeModal({} as App);
        modal.contentEl.empty = () => modal.contentEl.replaceChildren();
        document.body.appendChild(modal.contentEl);

        act(() => {
          ReactModal.prototype.onOpen.call(modal);
        });

        expect(planItems()).toEqual([
          "Premium models, with no API keys to set up",
          "Connectors, to Notion, Linear, Jira and 30+ more apps",
          "Premium web search, YouTube, X and OpenArtifacts, in every agent, Codex included",
          "Chats flagged when they wait on you",
        ]);
        act(() => {
          ReactModal.prototype.onClose.call(modal);
        });
        modal.contentEl.remove();
      });
    });
  });
});
