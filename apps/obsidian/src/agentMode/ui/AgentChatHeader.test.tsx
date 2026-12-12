import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1103";
const SEARCH_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1110";
const REMOVE_NAVIGATOR_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1133";
const HOME_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

function renderHeader(props: Partial<React.ComponentProps<typeof AgentChatHeader>> = {}) {
  const handlers = {
    onOpenCopilotSearch: jest.fn(),
    onOpenSettings: jest.fn(),
  };
  render(<AgentChatHeader {...handlers} {...props} />);
  return handlers;
}

function buttonNames(): (string | null)[] {
  return screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
}

describe("AgentChatHeader", () => {
  describe("AgentChatHeader()", () => {
    it(`names Copilot on the left and puts Find notes with Copilot search, then Copilot settings on the right (${ISSUE})`, () => {
      renderHeader();

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(buttonNames()).toEqual(["Find notes with Copilot search", "Copilot settings"]);
    });

    it(`is the frame of what it holds, so the new home's Relevant notes list opens from the header's bottom, under its button, not over it (${HOME_ISSUE})`, () => {
      renderHeader({ actions: <span data-testid="anchor" className="tw-absolute tw-top-full" /> });

      expect(screen.getByTestId("anchor").parentElement!.className).toContain("tw-relative");
    });

    it(`puts the buttons it is given between Find notes with Copilot search and Copilot settings, as the new home's Relevant notes (${HOME_ISSUE})`, () => {
      renderHeader({ actions: <button type="button" aria-label="Relevant notes" /> });

      expect(buttonNames()).toEqual([
        "Find notes with Copilot search",
        "Relevant notes",
        "Copilot settings",
      ]);
    });

    it(`names its search button Open Copilot search under the plain search icon when asked, as on the new home, whose search finds more than notes, and Find notes with Copilot search under the Copilot search icon otherwise (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)`, () => {
      renderHeader({ plainSearchIcon: true });
      const search = (name: string) => screen.getByRole("button", { name });
      expect(
        search("Open Copilot search").querySelector("svg")!.classList.contains("lucide-search")
      ).toBe(true);
      cleanup();

      renderHeader();
      expect(
        search("Find notes with Copilot search")
          .querySelector("svg")!
          .classList.contains("lucide-search")
      ).toBe(false);
    });

    it(`has no Copilot Navigator button and no attention dot (${REMOVE_NAVIGATOR_ISSUE})`, () => {
      renderHeader();

      expect(screen.queryByRole("button", { name: "Copilot Navigator" })).toBeNull();
      expect(document.querySelector("[data-attention-dot]")).toBeNull();
    });

    it(`opens Copilot search from its button with the keyboard on the button, even when the click that made the pane active moved the cursor into the chat input, so Escape in the search returns to the button (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)`, () => {
      const focusedAtOpen: (Element | null)[] = [];
      render(
        <>
          <AgentChatHeader
            onOpenCopilotSearch={() => focusedAtOpen.push(document.activeElement)}
            onOpenSettings={jest.fn()}
          />
          <textarea aria-label="Message" />
        </>
      );
      const button = screen.getByRole("button", { name: "Find notes with Copilot search" });
      screen.getByRole("textbox", { name: "Message" }).focus();

      fireEvent.click(button);

      expect(focusedAtOpen).toEqual([button]);
    });

    it(`hides Find notes with Copilot search inside a project when the header is narrower than 240 px, so the project name keeps its room (${SEARCH_ISSUE})`, () => {
      renderHeader({ breadcrumb: <span>Research</span> });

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
