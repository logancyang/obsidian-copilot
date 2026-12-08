import {
  openNavigatorWhenUnlocked,
  openSessionsSidebar,
  toggleSessionsSidebar,
  useSessionsSidebarToggle,
  type NavigatorHost,
} from "@/agentMode/navigator/openSessionsSidebar";
import {
  makeFakeWorkspaceApp,
  type FakeWorkspaceApp,
} from "@/agentMode/ui/testing/fakeWorkspaceApp";
import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import { act, renderHook } from "@testing-library/react";
import { revealSessionsSidebar } from "@/agentMode/navigator/revealSessionsSidebar";
import { NavigatorUpsellModal } from "@/agentMode/navigator/ui/NavigatorUpsell";
import {
  applyLicenseWithNavigator,
  verifyStoredToken,
  setNavigatorAccess,
} from "@/agentMode/ui/testing/navigatorAccess";
import { setSettings } from "@/settings/model";

jest.mock("@/entitlement");

const mockValidateLicenseKey = jest.fn<Promise<unknown>, [unknown, Record<string, unknown>]>(
  async () => ({ isValid: undefined })
);
jest.mock("@/LLMProviders/brevilabsClient", () => ({
  BrevilabsClient: {
    getInstance: () => ({
      validateLicenseKey: (app: unknown, context: Record<string, unknown>) =>
        mockValidateLicenseKey(app, context),
    }),
  },
}));

const mockOpenUpsell = jest.fn();
jest.mock("@/agentMode/navigator/revealSessionsSidebar", () => ({
  revealSessionsSidebar: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/agentMode/navigator/ui/NavigatorUpsell", () => ({
  NavigatorUpsellModal: jest.fn(() => ({ open: mockOpenUpsell })),
}));

interface TestPlugin {
  plugin: NavigatorHost;
  unload: () => void;
}

function makePlugin(workspace?: FakeWorkspaceApp): TestPlugin {
  const cleanups: Array<() => void> = [];
  const plugin = {
    app: workspace?.app ?? {},
    register: jest.fn((cleanup: () => void) => cleanups.push(cleanup)),
  } as unknown as NavigatorHost;
  return { plugin, unload: () => cleanups.forEach((cleanup) => cleanup()) };
}

describe("openSessionsSidebar", () => {
  beforeEach(() => jest.clearAllMocks());

  describe("openNavigatorWhenUnlocked()", () => {
    it("opens the Navigator once when a license key with Navigator access is applied after a prompt for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("plus-without-navigator");
      const { plugin, unload } = makePlugin();

      openNavigatorWhenUnlocked(plugin);
      await applyLicenseWithNavigator();
      await verifyStoredToken(false);
      await applyLicenseWithNavigator();

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      unload();
    });

    it("opens the Navigator when verifying the stored token grants the Navigator without any settings write for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("plus-without-navigator");
      const { plugin, unload } = makePlugin();

      openNavigatorWhenUnlocked(plugin);
      await verifyStoredToken(true);

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      unload();
    });

    it("keeps waiting through settings changes and verifications that do not grant the Navigator for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("plus-without-navigator");
      const { plugin, unload } = makePlugin();

      openNavigatorWhenUnlocked(plugin);
      setSettings({ isPaidUser: true });
      await verifyStoredToken(false);

      expect(revealSessionsSidebar).not.toHaveBeenCalled();
      await applyLicenseWithNavigator();
      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      unload();
    });

    it("opens a single Navigator when several prompts were shown before Navigator access activates for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const { plugin, unload } = makePlugin();

      openNavigatorWhenUnlocked(plugin);
      openNavigatorWhenUnlocked(plugin);
      await applyLicenseWithNavigator();

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      unload();
    });

    it("stops waiting once the plugin unloads for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const { plugin, unload } = makePlugin();

      openNavigatorWhenUnlocked(plugin);
      unload();
      await applyLicenseWithNavigator();

      expect(revealSessionsSidebar).not.toHaveBeenCalled();
    });
  });

  describe("openSessionsSidebar()", () => {
    it.each([
      { who: "a Supporter", access: "supporter", opens: "the Navigator" },
      {
        who: "a user whose stored entitlement is still being verified at startup",
        access: "unverified",
        opens: "the Navigator",
      },
      {
        who: "a Plus user without Navigator access",
        access: "plus-without-navigator",
        opens: "the dialog",
      },
      { who: "a free user", access: "free", opens: "the dialog" },
    ] as const)(
      "opens $opens for $who for https://github.com/Brevilabs/obsidian-copilot-private/issues/819",
      async ({ access, opens }) => {
        await setNavigatorAccess(access);
        const { plugin, unload } = makePlugin();

        await openSessionsSidebar(plugin);

        const opensNavigator = opens === "the Navigator";
        expect(revealSessionsSidebar).toHaveBeenCalledTimes(opensNavigator ? 1 : 0);
        expect(jest.mocked(NavigatorUpsellModal).mock.calls).toEqual(
          opensNavigator ? [] : [[plugin.app]]
        );
        expect(mockOpenUpsell).toHaveBeenCalledTimes(opensNavigator ? 0 : 1);
        unload();
      }
    );

    it("opens the Navigator for a Supporter without waiting for its background license check, reporting the navigator trigger, for https://github.com/Brevilabs/obsidian-copilot-private/issues/834", async () => {
      await setNavigatorAccess("supporter");
      mockValidateLicenseKey.mockImplementationOnce(() => new Promise(() => {}));
      const { plugin, unload } = makePlugin();

      await openSessionsSidebar(plugin);

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      expect(mockValidateLicenseKey).toHaveBeenCalledWith(plugin.app, { trigger: "navigator" });
      unload();
    });

    it("opens the Navigator without the dialog when the license check renews a stored token that lacked Navigator access for https://github.com/Brevilabs/obsidian-copilot-private/issues/834", async () => {
      await setNavigatorAccess("plus-without-navigator");
      mockValidateLicenseKey.mockImplementationOnce(async () => {
        await applyLicenseWithNavigator();
        return { isValid: true };
      });
      const { plugin, unload } = makePlugin();

      await openSessionsSidebar(plugin);

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      expect(mockOpenUpsell).not.toHaveBeenCalled();
      unload();
    });

    it("opens the dialog when the license check for a token without Navigator access cannot reach the server for https://github.com/Brevilabs/obsidian-copilot-private/issues/834", async () => {
      await setNavigatorAccess("plus-without-navigator");
      mockValidateLicenseKey.mockRejectedValueOnce(new Error("offline"));
      const { plugin, unload } = makePlugin();

      await openSessionsSidebar(plugin);

      expect(revealSessionsSidebar).not.toHaveBeenCalled();
      expect(mockOpenUpsell).toHaveBeenCalledTimes(1);
      unload();
    });

    it("opens the Navigator when Navigator access becomes active after the dialog was shown for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const { plugin, unload } = makePlugin();

      await openSessionsSidebar(plugin);
      await applyLicenseWithNavigator();

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      unload();
    });
  });

  describe("toggleSessionsSidebar()", () => {
    it("closes an open Navigator from the chat header's button — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      await setNavigatorAccess("supporter");
      const workspace = makeFakeWorkspaceApp();
      workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 });
      const { plugin, unload } = makePlugin(workspace);

      await toggleSessionsSidebar(plugin);

      expect(workspace.app.workspace.getLeavesOfType(SESSIONS_SIDEBAR_VIEWTYPE)).toHaveLength(0);
      expect(revealSessionsSidebar).not.toHaveBeenCalled();
      unload();
    });

    it("opens the Navigator when none is open", async () => {
      await setNavigatorAccess("supporter");
      const { plugin, unload } = makePlugin(makeFakeWorkspaceApp());

      await toggleSessionsSidebar(plugin);

      expect(revealSessionsSidebar).toHaveBeenCalledTimes(1);
      unload();
    });

    it("explains the Navigator, instead of closing it, to a user whose open Navigator is blocked for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const workspace = makeFakeWorkspaceApp();
      workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 });
      const { plugin, unload } = makePlugin(workspace);

      await toggleSessionsSidebar(plugin);

      expect(workspace.app.workspace.getLeavesOfType(SESSIONS_SIDEBAR_VIEWTYPE)).toHaveLength(1);
      expect(mockOpenUpsell).toHaveBeenCalledTimes(1);
      unload();
    });
  });

  describe("useSessionsSidebarToggle()", () => {
    it("reports whether the Navigator is open as its leaves come and go, and closes it from toggle — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      await setNavigatorAccess("supporter");
      const workspace = makeFakeWorkspaceApp();
      const { plugin, unload } = makePlugin(workspace);
      const { result } = renderHook(() => useSessionsSidebarToggle(plugin));
      expect(result.current.open).toBe(false);

      act(() => workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 }));
      expect(result.current.open).toBe(true);

      act(() => result.current.toggle());
      expect(result.current.open).toBe(false);
      unload();
    });
  });
});
