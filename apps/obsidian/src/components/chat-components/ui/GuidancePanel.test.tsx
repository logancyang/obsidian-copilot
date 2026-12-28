import { GuidancePanel, MiyoSetupGuidance } from "@/components/chat-components/ui/GuidancePanel";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("GuidancePanel", () => {
  describe("GuidancePanel()", () => {
    it("shows the title over the description, followed by its actions", () => {
      render(
        <GuidancePanel
          id="indexing"
          title="Miyo is still indexing this note"
          description="Try again."
        >
          <button type="button">Refresh</button>
        </GuidancePanel>
      );

      const panel = screen
        .getByText("Miyo is still indexing this note")
        .closest("[data-miyo-guidance]");
      expect(panel?.getAttribute("data-miyo-guidance")).toBe("indexing");
      expect(panel?.textContent).toBe("Miyo is still indexing this noteTry again.Refresh");
    });

    it("shows no action row when it has no actions", () => {
      const { container } = render(
        <GuidancePanel id="no-matches" title="No semantic matches yet" description="None found." />
      );

      expect(container.querySelector("[data-miyo-guidance]")?.childElementCount).toBe(1);
    });
  });

  describe("MiyoSetupGuidance()", () => {
    it("offers Download Miyo as a link to the given address and Set up in Copilot as a button under the title and description", () => {
      const onSetUp = jest.fn();
      render(
        <MiyoSetupGuidance
          title="Copilot search needs Miyo"
          description="Download Miyo, then connect it."
          downloadUrl="https://www.miyo.md/?utm_medium=test"
          onSetUp={onSetUp}
        />
      );

      expect(screen.getByText("Copilot search needs Miyo")).toBeTruthy();
      expect(screen.getByText("Download Miyo, then connect it.")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Download Miyo" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_medium=test"
      );
      fireEvent.click(screen.getByRole("button", { name: "Set up in Copilot" }));
      expect(onSetUp).toHaveBeenCalledTimes(1);
    });
  });
});
