import type { UiShell } from "@copilot/core/uiShell";
import { createContext, useContext } from "react";

// A notice shown where no shell is provided would otherwise vanish, so it throws to surface the missing provider: https://github.com/Brevilabs/obsidian-copilot-private/issues/994
export const UNPROVIDED_UI_SHELL: UiShell = Object.freeze({
  platform: Object.freeze({ isMobile: false, isMacOS: false }),
  notify(message: string): void {
    throw new Error(
      `No UI shell is provided to show the notice "${message}". Render the component under UiShellContext.Provider.`
    );
  },
});

export const UiShellContext = createContext<UiShell>(UNPROVIDED_UI_SHELL);

export function useUiShell(): UiShell {
  return useContext(UiShellContext);
}
