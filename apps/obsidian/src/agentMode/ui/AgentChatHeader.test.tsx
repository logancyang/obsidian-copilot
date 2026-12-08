import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1103";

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
      expect(navigator.querySelector(".tw-rounded-full")).toBeNull();
    });

    it(`puts the dot of the chat that most needs the user on the Navigator button, orange while one waits (${ISSUE})`, () => {
      renderHeader({ navigatorDot: "waiting" });

      const navigator = screen.getByRole("button", { name: "Copilot Navigator" });
      const dot = navigator.querySelector(".tw-rounded-full");
      expect(dot?.classList.contains("tw-bg-[var(--color-orange)]")).toBe(true);
      expect(dot?.getAttribute("aria-hidden")).toBe("true");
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
