import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1103";
const SEARCH_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1110";

function renderHeader(props: Partial<React.ComponentProps<typeof AgentChatHeader>> = {}) {
  const handlers = {
    onOpenSettings: jest.fn(),
    onToggleNavigator: jest.fn(),
  };
  render(<AgentChatHeader navigatorOpen={false} {...handlers} {...props} />);
  return handlers;
}

function buttonNames(): (string | null)[] {
  return screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
}

describe("AgentChatHeader", () => {
  describe("AgentChatHeader()", () => {
    it(`names Copilot on the left and puts Copilot settings, then the Navigator, on the right (${ISSUE})`, () => {
      renderHeader();

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(buttonNames()).toEqual(["Copilot settings", "Copilot Navigator"]);
    });

    it(`puts Find notes with Copilot search left of Copilot settings while Copilot search is available (${SEARCH_ISSUE})`, () => {
      renderHeader({ onOpenCopilotSearch: jest.fn() });

      expect(buttonNames()).toEqual([
        "Find notes with Copilot search",
        "Copilot settings",
        "Copilot Navigator",
      ]);
    });

    it(`opens Copilot search from its button (${SEARCH_ISSUE})`, () => {
      const onOpenCopilotSearch = jest.fn();
      renderHeader({ onOpenCopilotSearch });

      fireEvent.click(screen.getByRole("button", { name: "Find notes with Copilot search" }));

      expect(onOpenCopilotSearch).toHaveBeenCalledTimes(1);
    });

    it(`hides Find notes with Copilot search inside a project when the header is narrower than 240 px, so the project name keeps its room (${SEARCH_ISSUE})`, () => {
      renderHeader({ onOpenCopilotSearch: jest.fn(), breadcrumb: <span>Research</span> });

      const search = screen.getByRole("button", { name: "Find notes with Copilot search" });
      expect(search.classList.contains("tw-hidden")).toBe(true);
      expect(search.classList.contains("@[240px]/chat-header:tw-inline-flex")).toBe(true);
      expect(search.classList.contains("tw-inline-flex")).toBe(false);
    });

    it(`opens Copilot settings for the window the button sits in (${ISSUE})`, () => {
      const { onOpenSettings } = renderHeader();

      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(onOpenSettings).toHaveBeenCalledWith(window);
    });

    it(`toggles the Navigator from its button, shown pressed while the Navigator is open (${ISSUE})`, () => {
      const { onToggleNavigator } = renderHeader({ navigatorOpen: true });
      const navigator = screen.getByRole("button", { name: "Copilot Navigator" });

      fireEvent.click(navigator);

      expect(onToggleNavigator).toHaveBeenCalledTimes(1);
      expect(navigator.getAttribute("aria-pressed")).toBe("true");
    });

    it(`puts no dot on the Navigator button while no chat needs the user (${ISSUE})`, () => {
      renderHeader();

      const navigator = screen.getByRole("button", { name: "Copilot Navigator" });
      expect(navigator.querySelector("[data-attention-dot]")).toBeNull();
    });

    it(`puts the attention dot on the Navigator button while a chat needs the user (${ISSUE})`, () => {
      renderHeader({ navigatorDot: true });

      const navigator = screen.getByRole("button", { name: "Copilot Navigator" });
      expect(navigator.querySelector("[data-attention-dot]")).not.toBeNull();
    });

    it(`shows a breadcrumb after Copilot, and Copilot becomes the way back out of it, named by its text with no hover tooltip (${ISSUE})`, () => {
      const onLeaveBreadcrumb = jest.fn();
      renderHeader({ breadcrumb: <span>Research</span>, onLeaveBreadcrumb });
      const copilot = screen.getByRole("button", { name: "Copilot" });

      expect(copilot.hasAttribute("aria-label") || copilot.hasAttribute("title")).toBe(false);
      fireEvent.click(copilot);

      expect(screen.getByText("Research")).toBeTruthy();
      expect(onLeaveBreadcrumb).toHaveBeenCalledTimes(1);
    });

    it(`keeps Copilot as plain text when there is nothing to go back from (${ISSUE})`, () => {
      renderHeader();

      expect(screen.queryByRole("button", { name: "Copilot" })).toBeNull();
    });
  });
});
