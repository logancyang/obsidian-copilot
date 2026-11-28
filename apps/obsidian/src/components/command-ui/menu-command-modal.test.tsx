import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { MenuCommandModal } from "./menu-command-modal";

function renderResult(isMacOS: boolean) {
  const onInsert = jest.fn();
  const onReplace = jest.fn();
  render(
    <UiShellContext.Provider value={createFakeUiShell({ isMacOS })}>
      <MenuCommandModal
        open
        onClose={() => undefined}
        commandLabel="Fix grammar"
        contentState={{ type: "result", text: "The report is ready." }}
        followUpValue=""
        onFollowUpChange={() => undefined}
        onFollowUpSubmit={() => undefined}
        selectedModel="claude-sonnet-4-6|anthropic"
        onSelectModel={() => undefined}
        models={[]}
        onInsert={onInsert}
        onReplace={onReplace}
      />
    </UiShellContext.Provider>
  );
  return {
    onInsert,
    onReplace,
    input: screen.getByPlaceholderText("Enter follow-up instructions..."),
  };
}

describe("menu-command-modal", () => {
  describe("MenuCommandModal()", () => {
    it("replaces the selection on Command+Enter and inserts below it on Command+Shift+Enter on a Mac", () => {
      const { onInsert, onReplace, input } = renderResult(true);

      fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
      expect(onReplace).not.toHaveBeenCalled();

      fireEvent.keyDown(input, { key: "Enter", metaKey: true });
      fireEvent.keyDown(input, { key: "Enter", metaKey: true, shiftKey: true });
      expect(onReplace).toHaveBeenCalledTimes(1);
      expect(onInsert).toHaveBeenCalledTimes(1);
    });

    it("replaces the selection on Ctrl+Enter and inserts below it on Ctrl+Shift+Enter on Windows and Linux", () => {
      const { onInsert, onReplace, input } = renderResult(false);

      fireEvent.keyDown(input, { key: "Enter", metaKey: true });
      expect(onReplace).not.toHaveBeenCalled();

      fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
      fireEvent.keyDown(input, { key: "Enter", ctrlKey: true, shiftKey: true });
      expect(onReplace).toHaveBeenCalledTimes(1);
      expect(onInsert).toHaveBeenCalledTimes(1);
    });
  });
});
