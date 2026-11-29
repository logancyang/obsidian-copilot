import type { OpenPane, UiPlatform } from "@copilot/core/uiShell";
import { useUiShell } from "@copilot/core/uiShellContext";
import type { MouseEvent as ReactMouseEvent } from "react";

export interface OpenLinkClickProps {
  onClick: (event: ReactMouseEvent) => void;
  onAuxClick: (event: ReactMouseEvent) => void;
}

// Client code cannot import Obsidian's Keymap.isModEvent, so this repeats its rule: a middle click or Mod (Cmd on macOS, Ctrl elsewhere) opens a tab, Mod+Alt a split, Mod+Alt+Shift a window: https://github.com/Brevilabs/obsidian-copilot-private/issues/1008
function paneForClick(event: ReactMouseEvent, platform: UiPlatform): OpenPane {
  if (event.button === 1) return "tab";
  if (!(platform.isMacOS ? event.metaKey : event.ctrlKey)) return false;
  if (!event.altKey) return "tab";
  return event.shiftKey ? "window" : "split";
}

export function useOpenLinkClickProps(): (open: (pane: OpenPane) => void) => OpenLinkClickProps {
  const { platform } = useUiShell();
  return (open) => {
    const handle = (event: ReactMouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      open(paneForClick(event, platform));
    };
    return {
      onClick: handle,
      onAuxClick: (event) => {
        if (event.button === 1) handle(event);
      },
    };
  };
}
