import { AppContext } from "@/context";
import { RootDocumentContext } from "@/lib/portalContainer";
import { App } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";

export function createPluginRoot(container: Element | DocumentFragment, app: App): Root {
  const root = createRoot(container);
  return {
    render(children) {
      root.render(
        <AppContext.Provider value={app}>
          <RootDocumentContext.Provider value={container.ownerDocument}>
            {children}
          </RootDocumentContext.Provider>
        </AppContext.Provider>
      );
    },
    unmount() {
      root.unmount();
    },
  };
}
