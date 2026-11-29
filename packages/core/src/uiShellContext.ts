import type { UiShell } from "@copilot/core/uiShell";
import { createContext, useContext } from "react";

function missingShell(action: string): Error {
  return new Error(
    `No UI shell is provided to ${action}. Render the component under UiShellContext.Provider.`
  );
}

// A notice shown or a note opened where no shell is provided would otherwise vanish, so it throws to surface the missing provider: https://github.com/Brevilabs/obsidian-copilot-private/issues/994
export const UNPROVIDED_UI_SHELL: UiShell = Object.freeze({
  platform: Object.freeze({ isMobile: false, isMacOS: false }),
  notify(message: string): void {
    throw missingShell(`show the notice "${message}"`);
  },
  openNote(path: string): void {
    throw missingShell(`open "${path}"`);
  },
  openPath(path: string): void {
    throw missingShell(`open "${path}"`);
  },
  insertAtCursor(): void {
    throw missingShell("insert text at the cursor");
  },
});

export const UiShellContext = createContext<UiShell>(UNPROVIDED_UI_SHELL);

export function useUiShell(): UiShell {
  return useContext(UiShellContext);
}
