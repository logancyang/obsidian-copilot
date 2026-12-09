import { Tooltip, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1123";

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
});
