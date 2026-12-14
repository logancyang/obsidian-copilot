import { AgentSelectPane } from "@/agentMode/ui/AgentSelectPane";
import { AgentSelectView } from "@/agentMode/ui/AgentSelectView";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("AgentSelectPane", () => {
  describe("AgentSelectPane()", () => {
    const original = window.ResizeObserver;
    afterEach(() => {
      window.ResizeObserver = original;
    });

    it("tours agent selection and setup without configuring an agent or assuming chat is ready", () => {
      window.ResizeObserver = jest.fn(() => ({
        observe: jest.fn(),
        unobserve: jest.fn(),
        disconnect: jest.fn(),
      }));
      const configure = jest.fn();
      render(
        <AgentSelectPane controls={null}>
          <AgentSelectView
            rows={[
              {
                id: "claude",
                name: "Claude",
                description: "Claude Code",
                recommended: false,
                status: "absent",
                statusMessage: null,
              },
            ]}
            selectedId="claude"
            onSelect={jest.fn()}
            ctaLabel="Configure"
            footerNote={null}
            onCta={configure}
          />
        </AgentSelectPane>
      );
      fireEvent.click(screen.getByRole("button", { name: "Tour" }));
      expect(screen.getByRole("dialog").textContent).toContain("Choose an agent");
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.getByRole("dialog").textContent).toContain("Finish setup");
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(configure).not.toHaveBeenCalled();
    });

    it("keeps the chooser in a scrollable area above the persistent controls", () => {
      const { container } = render(
        <AgentSelectPane controls={<div>Agent controls</div>}>
          <div>Agent chooser</div>
        </AgentSelectPane>
      );

      expect(screen.getByText("Agent chooser").parentElement?.className).toContain("tw-m-auto");
      expect(screen.getByText("Agent chooser").parentElement?.parentElement?.className).toContain(
        "tw-overflow-y-auto"
      );
      expect(container.textContent).toBe("TourAgent chooserAgent controls");
    });
  });
});
