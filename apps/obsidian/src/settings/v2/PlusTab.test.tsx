import { DEFAULT_SETTINGS } from "@/constants";
import { TabProvider, useTab } from "@/contexts/TabContext";
import { setSettings, settingsAtom, settingsStore } from "@/settings/model";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE_1194 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1194";

const closeSettings = jest.fn<void, []>();
const openNewTeammate = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
const mockApp = { setting: { close: () => closeSettings() } };
let mockCanOpenNewTeammate = true;
jest.mock("@/contexts/PluginContext", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  usePlugin: () => ({
    app: mockApp,
    openNewTeammate: mockCanOpenNewTeammate ? () => openNewTeammate() : undefined,
  }),
}));

let mockLicenseStatus = "active";
let mockPending = false;
const navigateToPlusPage = jest.fn<void, unknown[]>();
jest.mock("@/plusUtils", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useLicenseState: () => ({ status: mockLicenseStatus }),
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useIsEntitlementVerificationPending: () => mockPending,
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

const SelectedTab: React.FC = () => <output>{useTab().selectedTab}</output>;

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
    setSettings(DEFAULT_SETTINGS);
    mockLicenseStatus = "active";
    mockPending = false;
    mockDesktop = true;
    mockCanOpenNewTeammate = true;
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

    it("opens the Basic tab from Configure models", () => {
      renderTab();

      fireEvent.click(screen.getByRole("button", { name: "Configure models" }));
      expect(screen.getByRole("status").textContent).toBe("basic");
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

    it(`disables Create a teammate where teammates can't be created, such as on mobile (${ISSUE_1194})`, () => {
      mockCanOpenNewTeammate = false;
      renderTab();

      const create = screen.getByRole("button", { name: "Create a teammate" });
      expect(create).toHaveProperty("disabled", true);
      fireEvent.click(create);
      expect(closeSettings).not.toHaveBeenCalled();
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
  });
});
