import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1103";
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
    it(`names Copilot on the left and puts Open Copilot search, then Copilot settings on the right (${ISSUE})`, () => {
      renderHeader();

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(buttonNames()).toEqual(["Open Copilot search", "Copilot settings"]);
    });

    it(`is the frame of what it holds, so the new home's Relevant notes list opens from the header's bottom, under its button, not over it (${HOME_ISSUE})`, () => {
      renderHeader({ actions: <span data-testid="anchor" className="tw-absolute tw-top-full" /> });

      expect(screen.getByTestId("anchor").parentElement!.className).toContain("tw-relative");
    });

    it(`puts the buttons it is given between Open Copilot search and Copilot settings, as the new home's Relevant notes (${HOME_ISSUE})`, () => {
      renderHeader({ actions: <button type="button" aria-label="Relevant notes" /> });

      expect(buttonNames()).toEqual(["Open Copilot search", "Relevant notes", "Copilot settings"]);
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
      const button = screen.getByRole("button", { name: "Open Copilot search" });
      screen.getByRole("textbox", { name: "Message" }).focus();

      fireEvent.click(button);

      expect(focusedAtOpen).toEqual([button]);
    });

    it(`opens Copilot settings for the window the button sits in (${ISSUE})`, () => {
      const { onOpenSettings } = renderHeader();

      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(onOpenSettings).toHaveBeenCalledWith(window);
    });

    it(`keeps Copilot as plain text when there is nothing to go back from (${ISSUE})`, () => {
      renderHeader();

      expect(screen.queryByRole("button", { name: "Copilot" })).toBeNull();
    });
  });
});
