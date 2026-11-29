import type { OpenPane } from "@copilot/core/uiShell";
import { useUiShell } from "@copilot/core/uiShellContext";
import type { MouseEvent as ReactMouseEvent } from "react";

export interface OpenLinkClickProps {
  onClick: (event: ReactMouseEvent) => void;
  onAuxClick: (event: ReactMouseEvent) => void;
}

export function useOpenLinkClickProps(): (open: (pane: OpenPane) => void) => OpenLinkClickProps {
  const shell = useUiShell();
  return (open) => {
    const handle = (event: ReactMouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      const { button, metaKey, ctrlKey, altKey, shiftKey } = event;
      open(shell.paneForClick({ button, metaKey, ctrlKey, altKey, shiftKey }));
    };
    return {
      onClick: handle,
      onAuxClick: (event) => {
        if (event.button === 1) handle(event);
      },
    };
  };
}
