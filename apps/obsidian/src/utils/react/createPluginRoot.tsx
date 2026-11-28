import { AppContext } from "@/context";
import type { UiShell } from "@copilot/core/uiShell";
import { UNPROVIDED_UI_SHELL, UiShellContext } from "@copilot/core/uiShellContext";
import { App } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";

// Views and modals in every box create their roots here, and neither they nor this core module may import the Obsidian shell, so the plugin installs it once at load: https://github.com/Brevilabs/obsidian-copilot-private/issues/994
let pluginRootShell: UiShell = UNPROVIDED_UI_SHELL;

export function setPluginRootShell(shell: UiShell): void {
  pluginRootShell = shell;
}

export function createPluginRoot(container: Element | DocumentFragment, app: App): Root {
  const root = createRoot(container);
  const shell = pluginRootShell;
  return {
    render(children) {
      root.render(
        <AppContext.Provider value={app}>
          <UiShellContext.Provider value={shell}>{children}</UiShellContext.Provider>
        </AppContext.Provider>
      );
    },
    unmount() {
      root.unmount();
    },
  };
}
