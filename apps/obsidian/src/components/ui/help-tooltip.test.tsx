import { HelpTooltip } from "@/components/ui/help-tooltip";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import type { UiShell } from "@copilot/core/uiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

function renderHelp(shell: UiShell) {
  render(
    <UiShellContext.Provider value={shell}>
      <HelpTooltip content="Higher values make replies more varied." />
    </UiShellContext.Provider>
  );
  return screen.getByRole("button");
}

describe("help-tooltip", () => {
  describe("HelpTooltip()", () => {
    it("opens its help on a phone when the help button is tapped", async () => {
      const button = renderHelp(createFakeUiShell({ isMobile: true }));

      fireEvent.touchStart(button);
      fireEvent.click(button);

      expect((await screen.findByRole("tooltip")).textContent).toBe(
        "Higher values make replies more varied."
      );
    });

    it("leaves its help closed on desktop when the help button is clicked, since desktop help opens on hover", () => {
      const button = renderHelp(createFakeUiShell({ isMobile: false }));

      fireEvent.click(button);

      expect(screen.queryByRole("tooltip")).toBeNull();
    });
  });
});
