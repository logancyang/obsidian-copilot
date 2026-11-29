import { revealSessionsSidebar } from "@/agentMode/navigator/revealSessionsSidebar";
import SessionsSidebarView from "@/agentMode/navigator/ui/SessionsSidebarView";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import type CopilotPlugin from "@/main";
import {
  applyLicenseWithNavigator,
  setNavigatorAccess,
  verifyStoredToken,
} from "@/agentMode/ui/testing/navigatorAccess";
import { act, fireEvent, screen } from "@testing-library/react";
import type { WorkspaceLeaf } from "obsidian";

jest.mock("@/entitlement");
jest.mock("@/agentMode/navigator/revealSessionsSidebar", () => ({
  revealSessionsSidebar: jest.fn().mockResolvedValue(undefined),
}));

const mockSidebarMounts = jest.fn();
const mockSidebarProps = jest.fn();
jest.mock("@/agentMode/navigator/ui/SessionsSidebar", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    SessionsSidebar: (props: object) => {
      mockSidebarProps(props);
      React.useEffect(() => mockSidebarMounts(), []);
      return React.createElement("button", { type: "button" }, "Sidebar content");
    },
  };
});

function makeView(agentSessionManager: object | undefined, customAgents?: CustomAgentStore) {
  const plugin = {
    app: {},
    agentSessionManager,
    agentDesktopView: "desktop",
    register: jest.fn(),
  } as unknown as CopilotPlugin;
  const leaf = { app: plugin.app, detach: jest.fn() } as unknown as WorkspaceLeaf;
  const view = new SessionsSidebarView(leaf, plugin, customAgents);
  const stopMigrationWatch = jest.fn();
  view.containerEl.onWindowMigrated = jest.fn(() => stopMigrationWatch);
  document.body.appendChild(view.containerEl);
  return { view, plugin, leaf, stopMigrationWatch };
}

describe("SessionsSidebarView", () => {
  describe("SessionsSidebarView", () => {
    beforeEach(async () => {
      mockSidebarMounts.mockClear();
      jest.mocked(revealSessionsSidebar).mockClear();
      await setNavigatorAccess("supporter");
    });

    it("identifies itself with the sessions sidebar view type for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
      const { view } = makeView({});

      expect(view.getViewType()).toBe(SESSIONS_SIDEBAR_VIEWTYPE);
      expect(view.getDisplayText()).toBe("Copilot Navigator");
      expect(view.getIcon()).toBe("panel-left");
    });

    it("renders the sessions sidebar when it opens and removes it when it closes for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const { view, stopMigrationWatch } = makeView({});

      await act(() => view.onOpen());
      expect(await screen.findByRole("button", { name: "Sidebar content" })).toBeTruthy();

      await act(() => view.onClose());
      expect(screen.queryByRole("button", { name: "Sidebar content" })).toBeNull();
      expect(stopMigrationWatch).toHaveBeenCalledTimes(1);
    });

    it("hands the sessions sidebar the custom agent store it was given, which the plugin no longer holds, so chats show their agents' faces (https://github.com/Brevilabs/obsidian-copilot-private/issues/984)", async () => {
      const customAgents = {} as CustomAgentStore;
      const { view } = makeView({}, customAgents);

      await act(() => view.onOpen());
      await screen.findByRole("button", { name: "Sidebar content" });

      expect(mockSidebarProps).toHaveBeenLastCalledWith(expect.objectContaining({ customAgents }));
      await act(() => view.onClose());
    });

    it("renders nothing while Agent Chat has no session manager for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const { view } = makeView(undefined);

      await act(() => view.onOpen());

      expect(screen.queryByRole("button")).toBeNull();
      await act(() => view.onClose());
    });

    it("shows only the access-ended notice instead of the Navigator list for a Plus user without Navigator access for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("plus-without-navigator");
      const { view } = makeView({});

      await act(() => view.onOpen());

      expect(await screen.findByText("Your preview access ended")).toBeTruthy();
      expect(screen.getByRole("button", { name: /See plans/ })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Sidebar content" })).toBeNull();
      await act(() => view.onClose());
    });

    it("closes its own leaf from the notice's Close button for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const { view, leaf } = makeView({});
      await act(() => view.onOpen());

      fireEvent.click(await screen.findByRole("button", { name: "Close" }));

      expect(leaf.detach).toHaveBeenCalledTimes(1);
      await act(() => view.onClose());
    });

    it("reveals the Navigator when a license key with Navigator access is applied after the notice was shown for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const { view, plugin } = makeView({});
      await act(() => view.onOpen());
      await screen.findByText("Your preview access ended");

      await act(() => applyLicenseWithNavigator());

      expect(screen.getByRole("button", { name: "Sidebar content" })).toBeTruthy();
      expect(revealSessionsSidebar).toHaveBeenCalledWith(plugin);
      await act(() => view.onClose());
    });

    it("keeps a Supporter's restored Navigator list mounted through startup verification, without flashing the notice or reopening it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("unverified");
      const { view } = makeView({});
      await act(() => view.onOpen());
      await screen.findByRole("button", { name: "Sidebar content" });

      await act(() => verifyStoredToken(true));

      expect(screen.getByRole("button", { name: "Sidebar content" })).toBeTruthy();
      expect(screen.queryByText("Your preview access ended")).toBeNull();
      expect(mockSidebarMounts).toHaveBeenCalledTimes(1);
      expect(revealSessionsSidebar).not.toHaveBeenCalled();
      await act(() => view.onClose());
    });

    it("shows the notice once startup verification finds no Navigator access for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("unverified");
      const { view } = makeView({});
      await act(() => view.onOpen());
      await screen.findByRole("button", { name: "Sidebar content" });

      await act(() => verifyStoredToken(false));

      expect(screen.getByText("Your preview access ended")).toBeTruthy();
      await act(() => view.onClose());
    });
  });
});
