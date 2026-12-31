import { DEFAULT_SETTINGS } from "@/constants";
import { TabProvider, useTab } from "@/contexts/TabContext";
import { setSettings, settingsAtom, settingsStore } from "@/settings/model";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE_1194 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1194";

const closeSettings = jest.fn<void, []>();
const openNewTeammate = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
const openCopilotSearch = jest.fn<Promise<void>, unknown[]>().mockResolvedValue(undefined);
let mockBoostConsent: unknown = null;
const mockApp = {
  setting: { close: () => closeSettings() },
  loadLocalStorage: (key: string) => (key === "copilot-search-ai-boost" ? mockBoostConsent : null),
};
jest.mock("@/contexts/PluginContext", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  usePlugin: () => ({
    app: mockApp,
    openNewTeammate: () => openNewTeammate(),
    openCopilotSearch: (...a: unknown[]) => openCopilotSearch(...a),
  }),
}));

let mockLicenseStatus = "active";
let mockPending = false;
let mockFeatures: Record<string, boolean | undefined> = {};
const navigateToPlusPage = jest.fn<void, unknown[]>();
jest.mock("@/plusUtils", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useLicenseState: () => ({ status: mockLicenseStatus }),
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useIsEntitlementVerificationPending: () => mockPending,
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useVerifiedFeature: (feature: string) => mockFeatures[feature],
  navigateToPlusPage: (...a: unknown[]) => navigateToPlusPage(...a),
}));

jest.mock("@/settings/v2/components/PlusSettings", () => ({
  PlusSettings: () => <div>License card</div>,
}));

const openTeammatesUpsell = jest.fn<void, unknown[]>();
jest.mock("@/agents/ui/CustomAgentsUpsell", () => ({
  CustomAgentsUpsellModal: class {
    constructor(...args: unknown[]) {
      openTeammatesUpsell(...args);
    }
    open() {}
  },
}));

let mockDesktop = true;
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => mockDesktop }));

import { PlusTab } from "@/settings/v2/PlusTab";

const SelectedTab: React.FC = () => {
  const { selectedTab, agentModelsRequest } = useTab();
  return <output>{[selectedTab, agentModelsRequest].filter(Boolean).join(":")}</output>;
};

const renderTab = () =>
  render(
    <TabProvider initialTab="plus">
      <SelectedTab />
      <PlusTab />
    </TabProvider>
  );

const rowOf = (title: string) => screen.getByText(title).closest<HTMLElement>(".tw-py-4")!;

const SWITCHES = [
  ["Premium web search", "premiumWebSearch"],
  ["YouTube", "youtubeTranscripts"],
  ["X", "xPosts"],
  ["OpenArtifacts", "openArtifacts"],
  ["Flag chats waiting on you", "flagChatsWaitingOnYou"],
  ["AI boost search", "aiBoostSearch"],
] as const;

describe("PlusTab", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLicenseStatus = "active";
    mockPending = false;
    mockDesktop = true;
    mockBoostConsent = true;
    mockFeatures = {
      search_ai_boost: true,
      custom_agents: true,
      connectors: true,
      self_host: false,
    };
    setSettings({ ...DEFAULT_SETTINGS, enableMiyo: true });
  });

  describe("PlusTab()", () => {
    it(`turns each Plus feature off and on again from its own switch (${ISSUE_1194})`, () => {
      renderTab();

      for (const [title, key] of SWITCHES) {
        const toggle = within(rowOf(title)).getByRole("switch");
        expect(toggle.getAttribute("aria-checked")).toBe("true");
        fireEvent.click(toggle);
        expect(settingsStore.get(settingsAtom)[key]).toBe(false);
        fireEvent.click(toggle);
        expect(settingsStore.get(settingsAtom)[key]).toBe(true);
      }
    });

    it("shows a saved off switch as off", () => {
      setSettings({ ...DEFAULT_SETTINGS, youtubeTranscripts: false });
      renderTab();

      expect(within(rowOf("YouTube")).getByRole("switch").getAttribute("aria-checked")).toBe(
        "false"
      );
    });

    it(`keeps each row at its saved state, disabled, while the license is still being checked (${ISSUE_1194})`, () => {
      mockPending = true;
      setSettings({ ...DEFAULT_SETTINGS, xPosts: false });
      renderTab();

      const toggle = within(rowOf("X")).getByRole("switch");
      fireEvent.click(toggle);
      expect(toggle.getAttribute("aria-checked")).toBe("false");
      expect(toggle.getAttribute("aria-disabled")).toBe("true");
      expect(settingsStore.get(settingsAtom).xPosts).toBe(false);
      expect(
        within(rowOf("Connectors")).getByRole("button", { name: "Open Connectors" })
      ).toHaveProperty("disabled", true);
    });

    it(`opens the Basic tab on OpenCode's model list from Configure models (${ISSUE_1194})`, () => {
      renderTab();

      fireEvent.click(screen.getByRole("button", { name: "Configure models" }));
      expect(screen.getByRole("status").textContent).toBe("basic:opencode");
    });

    it("opens the Connectors tab from Open Connectors", () => {
      renderTab();

      fireEvent.click(screen.getByRole("button", { name: "Open Connectors" }));
      expect(screen.getByRole("status").textContent).toBe("connectors");
    });

    it("closes settings and opens the new-teammate dialog from Create a teammate", () => {
      renderTab();

      fireEvent.click(screen.getByRole("button", { name: "Create a teammate" }));
      expect(closeSettings).toHaveBeenCalledTimes(1);
      expect(openNewTeammate).toHaveBeenCalledTimes(1);
    });

    it.each(["none", "inactive"])(
      `shows a Plus tag on every row, with the saved switches untouched, when the license is %s (${ISSUE_1194})`,
      (status) => {
        mockLicenseStatus = status;
        renderTab();

        expect(screen.queryAllByRole("switch")).toHaveLength(0);
        expect(screen.getAllByRole("button", { name: "Plus" })).toHaveLength(9);
        expect(screen.getByText("Also in Plus")).not.toBeNull();
        expect(settingsStore.get(settingsAtom).premiumWebSearch).toBe(true);
      }
    );

    it(`opens pricing tagged with the row's feature from a Plus tag (${ISSUE_1194})`, () => {
      mockLicenseStatus = "none";
      renderTab();

      fireEvent.click(within(rowOf("YouTube")).getByRole("button", { name: "Plus" }));
      expect(navigateToPlusPage).toHaveBeenCalledWith("plus_settings", "youtube");
      fireEvent.click(
        within(rowOf("Flag chats waiting on you")).getByRole("button", { name: "Plus" })
      );
      expect(navigateToPlusPage).toHaveBeenLastCalledWith("plus_settings", "waiting-on-you");
    });

    it(`opens the Copilot Teammates upgrade dialog from the Teammates row's Plus tag (${ISSUE_1194})`, () => {
      mockLicenseStatus = "none";
      renderTab();

      fireEvent.click(within(rowOf("Copilot Teammates")).getByRole("button", { name: "Plus" }));
      expect(openTeammatesUpsell).toHaveBeenCalledWith(mockApp, "plus_settings");
      expect(navigateToPlusPage).not.toHaveBeenCalled();
    });

    it(`shows the desktop-only notice in place of the tools on mobile (${ISSUE_1194})`, () => {
      mockDesktop = false;
      renderTab();

      expect(screen.getByText("Agent tools are available on desktop.")).not.toBeNull();
      expect(screen.queryByText("Premium web search")).toBeNull();
    });
    it(`offers Upgrade on only the row of a feature the licensed plan lacks (${ISSUE_1194})`, () => {
      mockFeatures = { ...mockFeatures, connectors: false };
      renderTab();

      const row = rowOf("Connectors");
      expect(within(row).getByText("Not in your current plan.")).not.toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Upgrade" }));
      expect(navigateToPlusPage).toHaveBeenCalledWith("plus_settings", "connectors");
      expect(screen.getAllByRole("switch")).toHaveLength(6);
      expect(screen.getByRole("button", { name: "Create a teammate" })).not.toBeNull();
    });

    it(`offers no Upgrade while the license is still being checked, so a plan's features never flash as missing (${ISSUE_1194})`, () => {
      mockPending = true;
      mockFeatures = {};
      renderTab();

      expect(screen.queryByText("Not in your current plan.")).toBeNull();
      expect(screen.queryByRole("button", { name: "Upgrade" })).toBeNull();
      expect(
        within(rowOf("Connectors")).getByRole("button", { name: "Open Connectors" })
      ).not.toBeNull();
    });

    it("offers Upgrade on AI boost search and on Copilot Teammates when the plan lacks them", () => {
      mockFeatures = { ...mockFeatures, search_ai_boost: false, custom_agents: false };
      renderTab();

      expect(within(rowOf("AI boost search")).queryByRole("switch")).toBeNull();
      fireEvent.click(within(rowOf("Copilot Teammates")).getByRole("button", { name: "Upgrade" }));
      expect(openTeammatesUpsell).toHaveBeenCalledWith(mockApp, "plus_settings");
      expect(screen.getAllByText("Not in your current plan.")).toHaveLength(2);
    });

    it(`says AI boost search needs Miyo, with a link to the Miyo tab, while Miyo isn't set up (${ISSUE_1194})`, () => {
      setSettings({ ...DEFAULT_SETTINGS, enableMiyo: false });
      renderTab();

      const row = rowOf("AI boost search");
      expect(within(row).getByText("Needs Miyo, which isn't set up.")).not.toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Set up Miyo" }));
      expect(screen.getByRole("status").textContent).toBe("miyo");
    });

    it(`says AI boost search is off on this device until it says yes, with a link to Copilot search (${ISSUE_1194})`, () => {
      mockBoostConsent = null;
      renderTab();

      const row = rowOf("AI boost search");
      expect(
        within(row).getByText("Off on this device until you say yes in Copilot search.")
      ).not.toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Open Copilot search" }));
      expect(closeSettings).toHaveBeenCalledTimes(1);
      expect(openCopilotSearch).toHaveBeenCalledWith("notes");
    });

    it("adds no AI boost note once Miyo is set up and this device said yes, or while the switch is off", () => {
      const { unmount } = renderTab();
      expect(within(rowOf("AI boost search")).queryByRole("button")).toBeNull();
      unmount();

      mockBoostConsent = null;
      setSettings({ ...DEFAULT_SETTINGS, enableMiyo: false, aiBoostSearch: false });
      renderTab();
      expect(within(rowOf("AI boost search")).queryByRole("button")).toBeNull();
    });

    it(`names the keys custom services use under the tools heading while they are on (${ISSUE_1194})`, () => {
      mockFeatures = { ...mockFeatures, self_host: true };
      setSettings({
        ...DEFAULT_SETTINGS,
        enableMiyo: true,
        enableSelfHostMode: true,
        selfHostSearchProvider: "perplexity",
        perplexityApiKey: "pplx-test",
        supadataApiKey: "",
      });
      renderTab();

      expect(
        screen.getByText(
          "Custom services are on: web search uses your Perplexity Sonar key. Reading a page isn't available with custom services, and YouTube and X still go through Brevilabs."
        )
      ).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Self-Host" }));
      expect(screen.getByRole("status").textContent).toBe("selfhost");
    });

    it("says nothing about custom services when they are off or the plan lacks them", () => {
      setSettings({ ...DEFAULT_SETTINGS, enableSelfHostMode: true });
      const { unmount } = renderTab();
      expect(screen.queryByText(/Custom services are on/)).toBeNull();
      unmount();

      mockFeatures = { ...mockFeatures, self_host: true };
      setSettings({ ...DEFAULT_SETTINGS, enableSelfHostMode: false });
      renderTab();
      expect(screen.queryByText(/Custom services are on/)).toBeNull();
    });
  });
});
