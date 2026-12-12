import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { renderWhileAnotherWindowIsActive } from "@/components/ui/testing/renderWhileAnotherWindowIsActive";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1144";

describe("popover", () => {
  describe("PopoverContent", () => {
    it(`opens in the window that holds its trigger while another window is active (${ISSUE})`, async () => {
      const rendered = await renderWhileAnotherWindowIsActive(
        <Popover open>
          <PopoverTrigger>Relevant notes</PopoverTrigger>
          <PopoverContent>Launch plan</PopoverContent>
        </Popover>
      );

      expect(document.body.querySelector("[role=dialog]")?.textContent).toBe("Launch plan");
      expect(rendered.activeWindowDocument.querySelector("[role=dialog]")).toBeNull();
      rendered.unmount();
    });
  });
});
