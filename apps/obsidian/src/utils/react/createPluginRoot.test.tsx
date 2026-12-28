import { useApp } from "@/context";
import { RootDocumentContext } from "@/lib/portalContainer";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { act } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1144";

describe("createPluginRoot", () => {
  describe("createPluginRoot()", () => {
    it(`gives the tree the app and the document that holds the root's container (${ISSUE})`, () => {
      const popoutDocument = document.implementation.createHTMLDocument("Popout");
      const container = popoutDocument.body.appendChild(popoutDocument.createElement("div"));
      const app = { appId: "vault" } as unknown as App;
      const seen: { app?: App; document?: Document | null } = {};
      function Probe() {
        seen.app = useApp();
        seen.document = React.useContext(RootDocumentContext);
        return null;
      }

      const root = createPluginRoot(container, app);
      act(() => root.render(<Probe />));

      expect(seen.app).toBe(app);
      expect(seen.document).toBe(popoutDocument);
      act(() => root.unmount());
    });
  });
});
