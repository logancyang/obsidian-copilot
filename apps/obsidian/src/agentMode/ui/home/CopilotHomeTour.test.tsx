import { CopilotHomeTour } from "@/agentMode/ui/home/CopilotHomeTour";
import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("CopilotHomeTour", () => {
  describe("CopilotHomeTour()", () => {
    const original = window.ResizeObserver;
    beforeEach(() => {
      window.ResizeObserver = jest.fn(() => ({
        observe: jest.fn(),
        unobserve: jest.fn(),
        disconnect: jest.fn(),
      }));
    });
    afterEach(() => {
      window.ResizeObserver = original;
    });

    function startTour(teammate: React.ReactNode) {
      render(
        <CopilotHomeFrame
          header={
            <CopilotHomeTour historyLoaded projectsLoaded teammatesLoaded hasTeammates locked />
          }
        >
          {teammate}
          <div data-tour="composer">Ask anything</div>
        </CopilotHomeFrame>
      );
      fireEvent.click(screen.getByRole("button", { name: "Tour" }));
    }

    it("explains Plus access when teammates are locked and keeps Tab within the tour", () => {
      startTour(
        <button type="button" data-tour="teammate">
          Copilot
        </button>
      );
      const next = screen.getByRole("button", { name: "Next" });
      const skip = screen.getByRole("button", { name: "Skip tour" });
      fireEvent.keyDown(next, { key: "Tab" });
      expect(document.activeElement).toBe(skip);
      fireEvent.keyDown(skip, { key: "Tab", shiftKey: true });
      expect(document.activeElement).toBe(next);
      fireEvent.click(next);
      expect(screen.getByRole("dialog").textContent).toContain("Plus");
      expect(screen.queryByText("Choose a teammate")).toBeNull();
    });

    it("skips missing pickers even when loading has finished", () => {
      startTour(null);
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.getByRole("dialog").textContent).toContain("Recent chats");
      expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
    });
  });
});
