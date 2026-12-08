import { ensureNavigatorEntitlement } from "@/agentMode/navigator/navigatorEntitlement";
import {
  NavigatorDrawer,
  NavigatorDrawerFrame,
  NavigatorDrawerHost,
  useNavigatorReplacesRecentChats,
} from "@/agentMode/navigator/ui/NavigatorDrawer";
import type { SessionsSidebarProps } from "@/agentMode/navigator/ui/SessionsSidebar";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import {
  applyLicenseWithNavigator,
  setNavigatorAccess,
  verifyStoredToken,
} from "@/agentMode/ui/testing/navigatorAccess";
import { AppContext, ChatViewEventTarget, EventTargetContext } from "@/context";
import type CopilotPlugin from "@/main";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { App } from "obsidian";
import React from "react";

jest.mock("@/entitlement");
jest.mock("@/agentMode/navigator/navigatorEntitlement", () => ({
  ...jest.requireActual("@/agentMode/navigator/navigatorEntitlement"),
  ensureNavigatorEntitlement: jest.fn(async () => true),
}));
const mockOpenUpsell = jest.fn();
jest.mock("@/agentMode/navigator/ui/NavigatorUpsell", () => ({
  NavigatorUpsellModal: jest.fn(() => ({ open: mockOpenUpsell })),
}));
jest.mock("@/agentMode/navigator/ui/SessionsSidebar", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    SessionsSidebar: ({ onClose }: SessionsSidebarProps) =>
      React.createElement("button", { type: "button", onClick: onClose }, "Close from list"),
  };
});

const app = new App();
const plugin = { app } as unknown as CopilotPlugin;

function renderFrame() {
  const onClose = jest.fn();
  const bus = new ChatViewEventTarget();
  const view = render(
    <EventTargetContext.Provider value={bus}>
      <NavigatorDrawerFrame onClose={onClose}>
        <button type="button">Chats</button>
      </NavigatorDrawerFrame>
    </EventTargetContext.Provider>
  );
  return { ...view, onClose, bus };
}

function renderDrawer({ open = true } = {}) {
  const onOpen = jest.fn();
  const onClose = jest.fn();
  const drawer = (isOpen: boolean) => (
    <AppContext.Provider value={app}>
      <NavigatorDrawer
        open={isOpen}
        onOpen={onOpen}
        onClose={onClose}
        manager={{} as AgentSessionManager}
        plugin={plugin}
        customAgents={undefined}
      />
    </AppContext.Provider>
  );
  const view = render(drawer(open));
  return { ...view, onOpen, onClose, setOpen: (isOpen: boolean) => view.rerender(drawer(isOpen)) };
}

function slidingOut(style: CSSStyleDeclaration): CSSStyleDeclaration {
  return new Proxy(style, {
    get: (target, key) => {
      if (key === "animationName") return "exit";
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function deferEntitlementCheck(): (allowed: boolean) => Promise<void> {
  let settle: (allowed: boolean) => void = () => {};
  jest
    .mocked(ensureNavigatorEntitlement)
    .mockImplementationOnce(() => new Promise((resolve) => (settle = resolve)));
  return (allowed) => act(async () => settle(allowed));
}

describe("NavigatorDrawer", () => {
  describe("NavigatorDrawerFrame()", () => {
    it("takes the focus when it opens, so Esc and the keyboard reach it, without scrolling, which would make the slide-in jump, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const focus = jest.spyOn(HTMLElement.prototype, "focus");

      renderFrame();

      const panel = screen.getByRole("region", { name: "Copilot Navigator" });
      expect(document.activeElement).toBe(panel);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      focus.mockRestore();
    });

    it("takes the focus back when Copilot Chat comes back into view, so the keyboard never reaches the chat under it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { bus } = renderFrame();
      const panel = screen.getByRole("region", { name: "Copilot Navigator" });
      screen.getByRole("button", { name: "Chats" }).focus();

      act(() => bus.queueVisible());

      expect(document.activeElement).toBe(panel);
    });

    it("names the panel for screen readers without an aria-label, which Obsidian would show as a tooltip over the whole panel, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      renderFrame();

      const panel = screen.getByRole("region", { name: "Copilot Navigator" });
      expect(panel.hasAttribute("aria-label") || panel.hasAttribute("title")).toBe(false);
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

    it("closes from a click on the chat beside it for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { container, onClose } = renderFrame();

      fireEvent.click(container.querySelector('[aria-hidden="true"]')!);

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("NavigatorDrawer()", () => {
    beforeEach(async () => {
      jest.mocked(ensureNavigatorEntitlement).mockClear();
      mockOpenUpsell.mockClear();
      await setNavigatorAccess("supporter");
    });

    it("shows nothing while closed, and once opened shows the chat list and checks the license so usage is counted, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const closed = renderDrawer({ open: false });
      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBeNull();
      expect(ensureNavigatorEntitlement).not.toHaveBeenCalled();
      closed.unmount();

      renderDrawer();

      expect(screen.getByRole("region", { name: "Copilot Navigator" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Close from list" })).toBeTruthy();
      expect(ensureNavigatorEntitlement).toHaveBeenCalledWith(app);
    });

    it("slides out when closed: it stays over the chat but lets clicks through, and leaves once its own slide-out ends, not a child's animation, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { setOpen } = renderDrawer();
      const panel = screen.getByRole("region", { name: "Copilot Navigator" });
      const styleOf = window.getComputedStyle.bind(window);
      const computedStyle = jest
        .spyOn(window, "getComputedStyle")
        .mockImplementation((element, pseudo) =>
          element === panel ? slidingOut(styleOf(element, pseudo)) : styleOf(element, pseudo)
        );

      setOpen(false);

      expect(screen.getByRole("region", { name: "Copilot Navigator" })).toBe(panel);
      expect(panel.parentElement?.classList.contains("tw-pointer-events-none")).toBe(true);
      fireEvent.animationEnd(screen.getByRole("button", { name: "Close from list" }));
      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBe(panel);

      fireEvent.animationEnd(panel);
      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBeNull();
      computedStyle.mockRestore();
    });

    it("leaves at once when closed with no slide-out running, so it never stays over the chat, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { setOpen } = renderDrawer();

      setOpen(false);

      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBeNull();
    });

    it("hands the list its close, so the list's own close button closes the Navigator, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { onClose } = renderDrawer();

      fireEvent.click(screen.getByRole("button", { name: "Close from list" }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("opens the Supporter dialog in place of the Navigator without access, then opens the Navigator once a license with access is applied, for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const settle = deferEntitlementCheck();
      const { onOpen, onClose } = renderDrawer();
      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBeNull();

      await settle(false);

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockOpenUpsell).toHaveBeenCalledTimes(1);
      expect(onOpen).not.toHaveBeenCalled();

      await act(() => applyLicenseWithNavigator());

      expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("keeps the chats through startup verification instead of flashing the dialog, and closes into the dialog once verification finds no access, for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("unverified");
      const settle = deferEntitlementCheck();
      const { onClose } = renderDrawer();
      expect(screen.getByRole("button", { name: "Close from list" })).toBeTruthy();

      await act(() => verifyStoredToken(false));
      await settle(false);

      expect(screen.queryByRole("button", { name: "Close from list" })).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockOpenUpsell).toHaveBeenCalledTimes(1);
    });

    it("closes into the Supporter dialog when a license check revokes the access that opened it, so its button never stays pressed over nothing, for https://github.com/Brevilabs/obsidian-copilot-private/issues/834", async () => {
      const settle = deferEntitlementCheck();
      const { onClose } = renderDrawer();
      await settle(true);
      expect(onClose).not.toHaveBeenCalled();

      await act(() => verifyStoredToken(false));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockOpenUpsell).toHaveBeenCalledTimes(1);
    });

    it("opens no dialog when the Navigator is closed before its license check finishes, for https://github.com/Brevilabs/obsidian-copilot-private/issues/834", async () => {
      await setNavigatorAccess("free");
      const settle = deferEntitlementCheck();
      const { setOpen } = renderDrawer();

      setOpen(false);
      await settle(false);

      expect(mockOpenUpsell).not.toHaveBeenCalled();
    });
  });

  describe("NavigatorDrawerHost()", () => {
    beforeEach(() => setNavigatorAccess("supporter"));

    it("hands the chat it wraps the Navigator's state and opens the Navigator over it when the Open Copilot Navigator command asks, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const bus = new ChatViewEventTarget();
      render(
        <AppContext.Provider value={app}>
          <EventTargetContext.Provider value={bus}>
            <NavigatorDrawerHost
              manager={{} as AgentSessionManager}
              plugin={plugin}
              customAgents={undefined}
            >
              {(navigator) => (
                <p>
                  {navigator.open ? "Navigator open" : "Navigator closed"},{" "}
                  {navigator.replacesRecentChats ? "no Recent chats" : "Recent chats"}
                </p>
              )}
            </NavigatorDrawerHost>
          </EventTargetContext.Provider>
        </AppContext.Provider>
      );
      expect(screen.getByText("Navigator closed, no Recent chats")).toBeTruthy();
      expect(screen.queryByRole("region", { name: "Copilot Navigator" })).toBeNull();

      act(() => bus.queueOpenNavigator());

      expect(screen.getByText("Navigator open, no Recent chats")).toBeTruthy();
      expect(screen.getByRole("region", { name: "Copilot Navigator" })).toBeTruthy();
    });
  });

  describe("useNavigatorReplacesRecentChats()", () => {
    it.each([
      { who: "a Supporter whose token carries navigator", access: "supporter", expected: true },
      {
        who: "a Supporter whose stored token is still verifying",
        access: "unverified",
        expected: true,
      },
      { who: "a Plus user without navigator", access: "plus-without-navigator", expected: false },
      { who: "a free user", access: "free", expected: false },
    ] as const)(
      "is $expected for $who, so only users without the Navigator keep Recent chats on the home, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103",
      async ({ access, expected }) => {
        await setNavigatorAccess(access);

        const { result } = renderHook(() => useNavigatorReplacesRecentChats());

        expect(result.current).toBe(expected);
      }
    );

    it("brings Recent chats back once a stored token turns out to lack navigator, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      await setNavigatorAccess("unverified");
      const { result } = renderHook(() => useNavigatorReplacesRecentChats());

      await act(() => verifyStoredToken(false));

      expect(result.current).toBe(false);
    });
  });
});
