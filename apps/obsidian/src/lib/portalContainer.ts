import * as React from "react";

export const RootDocumentContext = React.createContext<Document | null>(null);

// The active document is whichever window was active when Copilot last rendered, such as a Settings window that has
// since closed, so a menu drawn there never shows: https://github.com/Brevilabs/obsidian-copilot-private/issues/1144
export function usePortalContainer(container?: HTMLElement | null): HTMLElement {
  const rootDocument = React.useContext(RootDocumentContext);
  return container ?? (rootDocument ?? activeDocument).body;
}
