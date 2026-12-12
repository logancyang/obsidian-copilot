import { RootDocumentContext } from "@/lib/portalContainer";
import { act, render } from "@testing-library/react";
import React from "react";

interface AnotherWindowRender {
  activeWindowDocument: Document;
  unmount: () => void;
}

export async function renderWhileAnotherWindowIsActive(
  ui: React.ReactElement
): Promise<AnotherWindowRender> {
  const globals = window as unknown as { activeDocument: Document };
  const ownDocument = globals.activeDocument;
  const activeWindowDocument = document.implementation.createHTMLDocument("Settings");
  globals.activeDocument = activeWindowDocument;
  let unmountTree = () => {};
  await act(async () => {
    unmountTree = render(
      <RootDocumentContext.Provider value={document}>{ui}</RootDocumentContext.Provider>
    ).unmount;
  });
  return {
    activeWindowDocument,
    unmount: () => {
      unmountTree();
      globals.activeDocument = ownDocument;
    },
  };
}
