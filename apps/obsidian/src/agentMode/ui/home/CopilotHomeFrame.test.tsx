import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

function renderFrame(showTopLine: boolean) {
  const onOpenCopilotSearch = jest.fn();
  const onOpenSettings = jest.fn();
  render(
    <CopilotHomeFrame
      showTopLine={showTopLine}
      onOpenCopilotSearch={onOpenCopilotSearch}
      onOpenSettings={onOpenSettings}
    >
      <div data-testid="chat" />
    </CopilotHomeFrame>
  );
  return { onOpenCopilotSearch, onOpenSettings };
}

describe("CopilotHomeFrame", () => {
  describe("CopilotHomeFrame()", () => {
    it("shows the top line, flush with the content below it, above the chat", () => {
      renderFrame(true);

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Copilot settings" })).toBeTruthy();
      expect(screen.getByTestId("chat")).toBeTruthy();
      expect(document.querySelector(".tw-border-b")).toBeNull();
    });

    it("opens Copilot search, and Copilot settings in the top line's window, from the top line", () => {
      const { onOpenCopilotSearch, onOpenSettings } = renderFrame(true);

      fireEvent.click(screen.getByRole("button", { name: "Find notes with Copilot search" }));
      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(onOpenCopilotSearch).toHaveBeenCalledTimes(1);
      expect(onOpenSettings).toHaveBeenCalledWith(window);
    });

    it("shows only the chat when the top line is off", () => {
      renderFrame(false);

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(screen.getByTestId("chat")).toBeTruthy();
    });
  });
});
