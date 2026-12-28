import { RootDocumentContext, usePortalContainer } from "@/lib/portalContainer";
import { renderHook } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1144";

describe("portalContainer", () => {
  describe("usePortalContainer()", () => {
    const rootDocument = document.implementation.createHTMLDocument("Copilot Chat");
    const inRoot = ({ children }: { children: React.ReactNode }) => (
      <RootDocumentContext.Provider value={rootDocument}>{children}</RootDocumentContext.Provider>
    );

    it("returns the container its caller passes", () => {
      const panel = document.createElement("section");
      const { result } = renderHook(() => usePortalContainer(panel), { wrapper: inRoot });

      expect(result.current).toBe(panel);
    });

    it(`returns the body of the document that holds the Copilot root, not the active document (${ISSUE})`, () => {
      const { result } = renderHook(() => usePortalContainer(null), { wrapper: inRoot });

      expect(result.current).toBe(rootDocument.body);
    });

    it("returns the active document's body outside a Copilot root", () => {
      const { result } = renderHook(() => usePortalContainer());

      expect(result.current).toBe(activeDocument.body);
    });
  });
});
