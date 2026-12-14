import { renderWhileAnotherWindowIsActive } from "@/components/ui/testing/renderWhileAnotherWindowIsActive";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1123";
const WINDOW_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1144";

describe("tooltip", () => {
  describe("TooltipTrigger", () => {
    it(`turns off Obsidian's aria-label tooltip on the control it wraps, keeping its label and classes (${ISSUE})`, () => {
      render(
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label="New chat" className="tw-shrink-0" />
            </TooltipTrigger>
          </Tooltip>
        </TooltipProvider>
      );
      const button = screen.getByRole("button", { name: "New chat" });

      expect(button.classList.contains("[--no-tooltip:true]")).toBe(true);
      expect(button.classList.contains("tw-shrink-0")).toBe(true);
    });
  });

  describe("TooltipContent", () => {
    it(`opens in the window that holds its trigger while another window is active (${WINDOW_ISSUE})`, async () => {
      const rendered = await renderWhileAnotherWindowIsActive(
        <TooltipProvider>
          <Tooltip open>
            <TooltipTrigger>Filter chats</TooltipTrigger>
            <TooltipContent>Filter by teammate or project</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );

      expect(document.body.querySelector("[role=tooltip]")?.textContent).toBe(
        "Filter by teammate or project"
      );
      expect(rendered.activeWindowDocument.querySelector("[role=tooltip]")).toBeNull();
      rendered.unmount();
    });
  });
});
