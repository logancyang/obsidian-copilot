import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import type { UiShell } from "@copilot/core/uiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { render, screen, waitFor } from "@testing-library/react";
import React from "react";

async function openMenuOnceTriggerHasNoBox(shell: UiShell): Promise<HTMLElement> {
  render(
    <UiShellContext.Provider value={shell}>
      <DropdownMenu open modal={false}>
        <DropdownMenuTrigger>Chat actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </UiShellContext.Provider>
  );
  const placed = (await screen.findByRole("menu")).closest<HTMLElement>(
    "[data-radix-popper-content-wrapper]"
  );
  await waitFor(() => expect(placed?.style.transform).not.toBe("translate(0, -200%)"));
  return placed as HTMLElement;
}

describe("dropdown-menu", () => {
  describe("DropdownMenuContent()", () => {
    beforeAll(() => {
      Element.prototype.scrollIntoView = () => {};
    });

    it("keeps an open desktop menu visible when its trigger has no box on screen", async () => {
      const menu = await openMenuOnceTriggerHasNoBox(createFakeUiShell({ isMobile: false }));

      expect(menu.style.visibility).toBe("");
    });

    it("hides an open phone menu when its trigger has no box on screen, as when the trigger scrolls away", async () => {
      const menu = await openMenuOnceTriggerHasNoBox(createFakeUiShell({ isMobile: true }));

      expect(menu.style.visibility).toBe("hidden");
    });
  });
});
