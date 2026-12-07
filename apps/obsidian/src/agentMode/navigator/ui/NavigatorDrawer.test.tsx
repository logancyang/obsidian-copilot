import { ensureNavigatorEntitlement } from "@/agentMode/navigator/navigatorEntitlement";
import {
  NavigatorDrawer,
  NavigatorDrawerFrame,
  NavigatorUpsellPanel,
} from "@/agentMode/navigator/ui/NavigatorDrawer";
import type { SessionsSidebarProps } from "@/agentMode/navigator/ui/SessionsSidebar";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import {
  applyLicenseWithNavigator,
  setNavigatorAccess,
  verifyStoredToken,
} from "@/agentMode/ui/testing/navigatorAccess";
import { AppContext } from "@/context";
import type CopilotPlugin from "@/main";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { App } from "obsidian";
import React from "react";

jest.mock("@/entitlement");
jest.mock("@/agentMode/navigator/navigatorEntitlement", () => ({
  ...jest.requireActual("@/agentMode/navigator/navigatorEntitlement"),
  ensureNavigatorEntitlement: jest.fn(async () => true),
}));
jest.mock("@/agentMode/navigator/ui/SessionsSidebar", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    SessionsSidebar: ({ onPicked, onClose }: SessionsSidebarProps) =>
      React.createElement(
        "div",
        null,
        React.createElement("button", { type: "button", onClick: onPicked }, "Pick a chat"),
        React.createElement("button", { type: "button", onClick: onClose }, "Close from list")
      ),
  };
});

const app = new App();
const plugin = { app } as unknown as CopilotPlugin;

function renderFrame(paneWidth = 600) {
  jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(paneWidth);
  const onClose = jest.fn();
  const view = render(
    <NavigatorDrawerFrame onClose={onClose}>
      {(closeIfFillingPane) => (
        <button type="button" onClick={closeIfFillingPane}>
          Pick a chat
        </button>
      )}
    </NavigatorDrawerFrame>
  );
  return { ...view, onClose };
}

function renderDrawer({ open = true } = {}) {
  const onClose = jest.fn();
  const view = render(
    <AppContext.Provider value={app}>
      <NavigatorDrawer
        open={open}
        onClose={onClose}
        manager={{} as AgentSessionManager}
        plugin={plugin}
        customAgents={undefined}
      />
    </AppContext.Provider>
  );
  return { ...view, onClose };
}

describe("NavigatorDrawer", () => {
  afterEach(() => jest.restoreAllMocks());

  describe("NavigatorDrawerFrame()", () => {
    it("takes the focus when it opens, so Esc and the keyboard reach it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      renderFrame();

      expect(document.activeElement).toBe(
        screen.getByRole("region", { name: "Copilot Navigator" })
      );
    });

    it("closes on Esc, but not on an Esc a menu inside it already handled, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { onClose } = renderFrame();
      const panel = screen.getByRole("region", { name: "Copilot Navigator" });

      const handled = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      handled.preventDefault();
      panel.dispatchEvent(handled);
      expect(onClose).not.toHaveBeenCalled();

      fireEvent.keyDown(panel, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes from a click on the dimmed chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { container, onClose } = renderFrame();

      fireEvent.click(container.querySelector('[aria-hidden="true"]')!);

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
      [479, "closes", 1],
      [480, "stays open", 0],
    ])(
      "in a %ipx pane, %s after a chat is picked, since only a Navigator filling the pane hides the chat, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103",
      (paneWidth, _outcome, closes) => {
        const { onClose } = renderFrame(paneWidth);

        fireEvent.click(screen.getByRole("button", { name: "Pick a chat" }));

        expect(onClose).toHaveBeenCalledTimes(closes);
      }
    );
  });

  describe("NavigatorUpsellPanel()", () => {
    it("says the Navigator is a preview for Supporters above the upsell, and closes from its close button, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const onClose = jest.fn();
      render(
        <AppContext.Provider value={app}>
          <NavigatorUpsellPanel onClose={onClose} />
        </AppContext.Provider>
      );

      expect(
        screen.getByRole("heading", { name: "Copilot Navigator is a preview for Supporters" })
      ).toBeTruthy();
      expect(screen.getByRole("button", { name: /See plans/ })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Close Copilot Navigator" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("NavigatorDrawer()", () => {
    beforeEach(async () => {
      jest.mocked(ensureNavigatorEntitlement).mockClear();
      await setNavigatorAccess("supporter");
    });

    it("shows nothing while closed, and once opened shows the chat list and checks the license so usage is counted, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const closed = renderDrawer({ open: false });
      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBeNull();
      expect(ensureNavigatorEntitlement).not.toHaveBeenCalled();
      closed.unmount();

      renderDrawer();

      expect(screen.getByRole("region", { name: "Copilot Navigator" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Pick a chat" })).toBeTruthy();
      expect(ensureNavigatorEntitlement).toHaveBeenCalledWith(app);
    });

    it("hands the list its close, so the list's own close button closes the Navigator, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { onClose } = renderDrawer();

      fireEvent.click(screen.getByRole("button", { name: "Close from list" }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows the Supporter upsell instead of the chats without Navigator access, and swaps in the chats once a license with access is applied, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      await setNavigatorAccess("free");
      renderDrawer();

      expect(
        screen.getByRole("heading", { name: "Copilot Navigator is a preview for Supporters" })
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Pick a chat" })).toBeNull();

      await act(() => applyLicenseWithNavigator());

      expect(screen.getByRole("button", { name: "Pick a chat" })).toBeTruthy();
    });

    it("keeps the chats through startup verification instead of flashing the upsell, and shows the upsell once verification finds no access, for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("unverified");
      renderDrawer();
      expect(screen.getByRole("button", { name: "Pick a chat" })).toBeTruthy();

      await act(() => verifyStoredToken(false));

      expect(screen.queryByRole("button", { name: "Pick a chat" })).toBeNull();
      expect(
        screen.getByRole("heading", { name: "Copilot Navigator is a preview for Supporters" })
      ).toBeTruthy();
    });
  });
});
