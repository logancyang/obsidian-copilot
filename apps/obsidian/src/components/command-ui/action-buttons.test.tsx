import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { ActionButtons } from "./action-buttons";

describe("action-buttons", () => {
  describe("ActionButtons()", () => {
    it("offers Run again beside Insert and Replace once a result is ready", () => {
      const onRunAgain = jest.fn();
      render(<ActionButtons state="result" onRunAgain={onRunAgain} />);
      expect(screen.getByText("Insert")).not.toBeNull();
      fireEvent.click(screen.getByText("Run again"));
      expect(onRunAgain).toHaveBeenCalledTimes(1);
    });
    it("offers Run again from the idle state so a failed run can be retried", () => {
      render(<ActionButtons state="idle" onRunAgain={() => undefined} />);
      expect(screen.getByText("Run again")).not.toBeNull();
      expect(screen.queryByText("Insert")).toBeNull();
    });
    it("replaces Run again with Stop while generating", () => {
      render(<ActionButtons state="loading" onRunAgain={() => undefined} />);
      expect(screen.getByText("Stop")).not.toBeNull();
      expect(screen.queryByText("Run again")).toBeNull();
    });
    it("hides Run again when there is no prompt to rerun", () => {
      render(<ActionButtons state="result" />);
      expect(screen.queryByText("Run again")).toBeNull();
    });
    it("names the Command key in the Insert and Replace shortcuts on a Mac", () => {
      render(
        <UiShellContext.Provider value={createFakeUiShell({ isMacOS: true })}>
          <ActionButtons state="result" />
        </UiShellContext.Provider>
      );
      expect(screen.getByTitle("Insert below selection (⌘+Shift+Enter)")).not.toBeNull();
      expect(screen.getByTitle("Replace selection (⌘+Enter)")).not.toBeNull();
      expect(screen.queryByText("Ctrl")).toBeNull();
    });
    it("names the Ctrl key in the Insert and Replace shortcuts on Windows and Linux", () => {
      render(
        <UiShellContext.Provider value={createFakeUiShell({ isMacOS: false })}>
          <ActionButtons state="result" />
        </UiShellContext.Provider>
      );
      expect(screen.getByTitle("Insert below selection (Ctrl+Shift+Enter)")).not.toBeNull();
      expect(screen.getByTitle("Replace selection (Ctrl+Enter)")).not.toBeNull();
      expect(screen.getAllByText("Ctrl")).toHaveLength(2);
    });
  });
});
