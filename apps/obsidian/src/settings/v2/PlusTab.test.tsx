import { DEFAULT_SETTINGS } from "@/constants";
import { TabProvider, useTab } from "@/contexts/TabContext";
import { setSettings, settingsAtom, settingsStore } from "@/settings/model";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE_1194 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1194";
const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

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
jest.mock("@/plusUtils", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useLicenseState: () => ({ status: mockLicenseStatus }),
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useIsEntitlementVerificationPending: () => mockPending,
}));

jest.mock("@/settings/v2/components/PlusSettings", () => ({
  PlusSettings: () => <div>License card</div>,
}));
jest.mock("@/settings/v2/components/LicenseStatus", () => ({
  LicenseStatus: ({ readUsage }: { readUsage?: () => Promise<unknown> }) => {
    mockReadUsage = readUsage;
    return null;
  },
}));

let mockReadUsage: (() => Promise<unknown>) | undefined;
const mockReadPlanUsage = jest.fn<Promise<unknown>, []>();
jest.mock("@/agentMode", () => ({
  CopilotPlusUsageReader: class {
    readPlanUsage() {
      return mockReadPlanUsage();
    }
  },
}));

let mockDesktop = true;
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => mockDesktop }));

import { PlusTab } from "@/settings/v2/PlusTab";
import { NO_LICENSE_USAGE } from "@/settings/v2/components/ui/LicenseStatusBar";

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
  ["AI chat status", "flagChatsWaitingOnYou"],
  ["AI boost search", "aiBoostSearch"],
] as const;

describe("PlusTab", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLicenseStatus = "active";
    mockPending = false;
    mockDesktop = true;
    mockCanOpenNewTeammate = true;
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

    it(`disables Create a teammate where teammates can't be created, such as on mobile (${ISSUE_1194})`, () => {
      mockCanOpenNewTeammate = false;
      renderTab();

      const create = screen.getByRole("button", { name: "Create a teammate" });
      expect(create).toHaveProperty("disabled", true);
      fireEvent.click(create);
      expect(closeSettings).not.toHaveBeenCalled();
    });

    it(`lists every feature with a guide link and no switch, button or Plus tag, with the saved switches untouched, without a license (${ISSUE_1194})`, () => {
      mockLicenseStatus = "none";
      setSettings({ ...DEFAULT_SETTINGS, youtubeTranscripts: false });
      renderTab();

      expect(screen.queryAllByRole("switch")).toHaveLength(0);
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      expect(screen.getByRole("link", { name: "Copilot Teammates Guide ↗" })).not.toBeNull();
      expect(screen.getByRole("link", { name: "See plans" })).not.toBeNull();
      expect(screen.getByText("Also in Plus")).not.toBeNull();
      expect(settingsStore.get(settingsAtom).premiumWebSearch).toBe(true);
      expect(settingsStore.get(settingsAtom).youtubeTranscripts).toBe(false);
    });

    it(`shows each saved choice but lets none change, with no AI boost note, while the license is inactive (${ISSUE_1200})`, () => {
      mockLicenseStatus = "inactive";
      setSettings({ ...DEFAULT_SETTINGS, enableMiyo: false, youtubeTranscripts: false });
      renderTab();

      for (const [title, key] of SWITCHES) {
        const toggle = within(rowOf(title)).getByRole("switch");
        fireEvent.click(toggle);
        expect(toggle.getAttribute("aria-disabled")).toBe("true");
        expect(toggle.getAttribute("aria-checked")).toBe(String(key !== "youtubeTranscripts"));
        expect(settingsStore.get(settingsAtom)[key]).toBe(key !== "youtubeTranscripts");
      }
      for (const name of ["Configure models", "Create a teammate", "Open Connectors"]) {
        expect(screen.getByRole("button", { name })).toHaveProperty("disabled", true);
      }
      expect(screen.queryByText("Needs Miyo, which isn't set up.")).toBeNull();
    });

    it(`shows the desktop-only notice in place of the tools on mobile (${ISSUE_1194})`, () => {
      mockDesktop = false;
      renderTab();

      expect(screen.getByText("Agent tools are available on desktop.")).not.toBeNull();
      expect(screen.queryByText("Premium web search")).toBeNull();
    });

    it(`reads the license bar's usage from the plan, and as empty when the plan reports none (${ISSUE_1200})`, async () => {
      const windows = [{ id: "weekly", label: "Weekly", percent: 34 }];
      renderTab();

      mockReadPlanUsage.mockResolvedValue({
        kind: "usage",
        planUsage: { windows, updatedAt: 0 },
      });
      expect(await mockReadUsage?.()).toEqual(windows);
      mockReadPlanUsage.mockResolvedValue({ kind: "unavailable" });
      expect(await mockReadUsage?.()).toBe(NO_LICENSE_USAGE);
    });

    it(`gives the license bar no usage on mobile, where agent code can't load (${ISSUE_1200})`, () => {
      mockDesktop = false;
      renderTab();

      expect(mockReadUsage).toBeUndefined();
    });

    it(`says AI boost search needs Miyo, with a link to the Miyo tab, while Miyo isn't set up (${ISSUE_1194})`, () => {
      setSettings({ ...DEFAULT_SETTINGS, enableMiyo: false });
      renderTab();

      const row = rowOf("AI boost search");
      expect(within(row).getByText("Needs Miyo, which isn't set up.")).not.toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Set up Miyo" }));
      expect(screen.getByRole("status").textContent).toBe("miyo");
    });

    it(`adds no AI boost note once Miyo is set up or while the switch is off (${ISSUE_1194})`, () => {
      const { unmount } = renderTab();
      expect(within(rowOf("AI boost search")).queryByRole("button")).toBeNull();
      unmount();

      setSettings({ ...DEFAULT_SETTINGS, enableMiyo: false, aiBoostSearch: false });
      renderTab();
      expect(within(rowOf("AI boost search")).queryByRole("button")).toBeNull();
    });
  });
});
