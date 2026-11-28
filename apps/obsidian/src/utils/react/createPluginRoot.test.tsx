import { useApp } from "@/context";
import { createPluginRoot, setPluginRootShell } from "@/utils/react/createPluginRoot";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import type { UiShell } from "@copilot/core/uiShell";
import { UNPROVIDED_UI_SHELL, useUiShell } from "@copilot/core/uiShellContext";
import { act } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

const vaultApp = { vault: { getName: () => "Garden" } } as unknown as App;

interface ReadContextsProps {
  onRead: (app: App, shell: UiShell) => void;
}

function ReadContexts({ onRead }: ReadContextsProps): React.ReactElement {
  onRead(useApp(), useUiShell());
  return <span>Read</span>;
}

function mountReader(app: App): { reads: Array<{ app: App; shell: UiShell }>; rerender(): void } {
  const reads: Array<{ app: App; shell: UiShell }> = [];
  const root = createPluginRoot(document.createElement("div"), app);
  const element = () => (
    <ReadContexts onRead={(readApp, shell) => reads.push({ app: readApp, shell })} />
  );
  act(() => root.render(element()));
  return { reads, rerender: () => act(() => root.render(element())) };
}

describe("createPluginRoot", () => {
  afterEach(() => {
    setPluginRootShell(UNPROVIDED_UI_SHELL);
  });

  describe("createPluginRoot()", () => {
    it("renders children with the app it was given and the installed shell", () => {
      const desktopShell = createFakeUiShell();
      setPluginRootShell(desktopShell);

      const { reads } = mountReader(vaultApp);

      expect(reads).toEqual([{ app: vaultApp, shell: desktopShell }]);
    });

    it("hands children the same shell object on every render", () => {
      setPluginRootShell(createFakeUiShell({ isMobile: true }));
      const { reads, rerender } = mountReader(vaultApp);

      rerender();

      expect(reads).toHaveLength(2);
      expect(reads[1].shell).toBe(reads[0].shell);
    });

    it("renders children with the unprovided shell while no shell is installed", () => {
      const { reads } = mountReader(vaultApp);

      expect(reads[0].shell).toBe(UNPROVIDED_UI_SHELL);
    });
  });

  describe("setPluginRootShell()", () => {
    it("keeps a root on the shell it was created with when another shell is installed later", () => {
      const firstShell = createFakeUiShell();
      setPluginRootShell(firstShell);
      const { reads, rerender } = mountReader(vaultApp);

      setPluginRootShell(createFakeUiShell({ isMobile: true }));
      rerender();

      expect(reads.map((read) => read.shell)).toEqual([firstShell, firstShell]);
    });
  });
});
