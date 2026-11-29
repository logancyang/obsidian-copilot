import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import { UNPROVIDED_UI_SHELL, UiShellContext, useUiShell } from "@copilot/core/uiShellContext";
import { renderHook } from "@testing-library/react";
import React from "react";

describe("uiShellContext", () => {
  describe("useUiShell()", () => {
    it("returns the shell the nearest provider hands out", () => {
      const phoneShell = createFakeUiShell({ isMobile: true });
      const { result } = renderHook(() => useUiShell(), {
        wrapper: ({ children }) => (
          <UiShellContext.Provider value={phoneShell}>{children}</UiShellContext.Provider>
        ),
      });

      expect(result.current).toBe(phoneShell);
      expect(result.current.platform.isMobile).toBe(true);
    });

    it("returns the unprovided shell, which reads as a desktop that is not a Mac, when no provider is above", () => {
      const { result } = renderHook(() => useUiShell());

      expect(result.current).toBe(UNPROVIDED_UI_SHELL);
      expect(result.current.platform).toEqual({ isMobile: false, isMacOS: false });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/994 throws, naming the message, when a notice is shown with no provider above, so the notice is not silently lost", () => {
      const { result } = renderHook(() => useUiShell());

      expect(() => result.current.notify("Saved to Copilot/notes.md")).toThrow(
        'No UI shell is provided to show the notice "Saved to Copilot/notes.md"'
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/994 throws, naming the path, when a note or path is opened or text inserted with no provider above, so the action is not silently lost", () => {
      const { result } = renderHook(() => useUiShell());

      expect(() => result.current.openNote("notes/today.md")).toThrow(
        'No UI shell is provided to open "notes/today.md"'
      );
      expect(() => result.current.openPath("/Users/me/report.pdf", { pane: "tab" })).toThrow(
        'No UI shell is provided to open "/Users/me/report.pdf"'
      );
      expect(() => result.current.insertAtCursor("The reply")).toThrow(
        "No UI shell is provided to insert text at the cursor"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/994 throws when a link click is read with no provider above, so a Cmd-click does not quietly open as a plain click", () => {
      const { result } = renderHook(() => useUiShell());

      expect(() =>
        result.current.paneForClick({
          button: 0,
          metaKey: true,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
        })
      ).toThrow("No UI shell is provided to choose the pane a link click opens in");
    });
  });
});
