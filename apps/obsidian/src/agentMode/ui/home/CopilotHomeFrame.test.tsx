import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import { render, screen } from "@testing-library/react";
import React from "react";

function renderFrame(showTopLine: boolean) {
  render(
    <CopilotHomeFrame
      showTopLine={showTopLine}
      onOpenCopilotSearch={() => {}}
      onOpenSettings={() => {}}
    >
      <div data-testid="chat" />
    </CopilotHomeFrame>
  );
}

describe("CopilotHomeFrame", () => {
  describe("CopilotHomeFrame()", () => {
    it("shows the top line, flush with the content below it, above the chat", () => {
      renderFrame(true);

      expect(screen.getByRole("button", { name: "Copilot settings" })).toBeTruthy();
      expect(screen.getByTestId("chat")).toBeTruthy();
      expect(document.querySelector(".tw-border-b")).toBeNull();
    });

    it("shows only the chat when the top line is off", () => {
      renderFrame(false);

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(screen.getByTestId("chat")).toBeTruthy();
    });
  });
});
