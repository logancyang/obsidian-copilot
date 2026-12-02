import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import type { UiShell } from "@copilot/core/uiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { render, screen, waitFor } from "@testing-library/react";
import React from "react";

async function openPopoverOnceTriggerHasNoBox(shell: UiShell): Promise<HTMLElement> {
  render(
    <UiShellContext.Provider value={shell}>
      <Popover open>
        <PopoverTrigger>Chat settings</PopoverTrigger>
        <PopoverContent>Temperature</PopoverContent>
      </Popover>
    </UiShellContext.Provider>
  );
  const placed = (await screen.findByText("Temperature")).closest<HTMLElement>(
    "[data-radix-popper-content-wrapper]"
  );
  await waitFor(() => expect(placed?.style.transform).not.toBe("translate(0, -200%)"));
  return placed as HTMLElement;
}

describe("popover", () => {
  describe("PopoverContent()", () => {
    it("keeps an open desktop popover visible when its trigger has no box on screen", async () => {
      const popover = await openPopoverOnceTriggerHasNoBox(createFakeUiShell({ isMobile: false }));

      expect(popover.style.visibility).toBe("");
    });

    it("hides an open phone popover when its trigger has no box on screen, as when the trigger scrolls away", async () => {
      const popover = await openPopoverOnceTriggerHasNoBox(createFakeUiShell({ isMobile: true }));

      expect(popover.style.visibility).toBe("hidden");
    });
  });
});
