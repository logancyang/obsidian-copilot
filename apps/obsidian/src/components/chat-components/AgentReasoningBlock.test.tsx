import { AgentReasoningBlock } from "@/components/chat-components/AgentReasoningBlock";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("AgentReasoningBlock", () => {
  describe("AgentReasoningBlock()", () => {
    it("keeps the brain icon when reasoning changes from active to complete", () => {
      const { container, rerender } = render(
        <AgentReasoningBlock
          status="reasoning"
          elapsedSeconds={3}
          steps={["Inspecting the current interface"]}
        />
      );

      expect(container.querySelector(".lucide-brain")).toBeTruthy();
      expect(container.querySelector(".copilot-spinner")).toBeNull();
      expect(container.textContent).toContain("Reasoning...");
      expect(screen.queryByText("3s")).toBeNull();
      expect(container.querySelector(".copilot-shimmer-text")?.textContent).toBe("...");

      rerender(
        <AgentReasoningBlock
          status="complete"
          elapsedSeconds={4}
          steps={["Inspecting the current interface"]}
        />
      );

      expect(container.querySelector(".lucide-brain")).toBeTruthy();
      expect(container.querySelector(".copilot-spinner")).toBeNull();
      expect(screen.getByText("Thought for")).toBeTruthy();
      expect(screen.getByText("4s")).toBeTruthy();
      expect(container.querySelector(".copilot-shimmer-text")).toBeNull();
    });

    it("keeps the opened thought card's step text selectable (https://github.com/logancyang/obsidian-copilot/issues/5036)", () => {
      const { container } = render(
        <AgentReasoningBlock
          status="reasoning"
          elapsedSeconds={3}
          steps={["Inspecting the current interface"]}
        />
      );

      // The card renders its body only while expanded. https://github.com/logancyang/obsidian-copilot/issues/5036
      fireEvent.click(screen.getByRole("button"));

      const list = container.querySelector("ul");
      expect(list).toBeTruthy();
      expect(list?.classList.contains("tw-select-text")).toBe(true);
    });
  });
});
