import { DEFAULT_SETTINGS } from "@/constants";
import { setSettings, settingsAtom, settingsStore } from "@/settings/model";
import { AdvancedSettings } from "@/settings/v2/components/AdvancedSettings";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE_1162 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1162";

jest.mock("@/contexts/PluginContext", () => ({ usePlugin: () => ({}) }));
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => false }));
jest.mock("@/settings/v2/components/DebuggingSupportSection", () => ({
  DebuggingSupportSection: () => null,
}));

describe("AdvancedSettings", () => {
  describe("AdvancedSettings()", () => {
    beforeEach(() => setSettings(DEFAULT_SETTINGS));

    it(`turns on tab management from its switch under Copilot Chat, which starts off and says closing a tab never stops its chat (${ISSUE_1162})`, () => {
      render(<AdvancedSettings />);

      expect(screen.getByText("Copilot Chat")).not.toBeNull();
      const row = screen.getByText("Enable tab management").parentElement!.parentElement!;
      expect(within(row).getByText(/Closing a tab never stops or deletes its chat/)).not.toBeNull();
      expect(settingsStore.get(settingsAtom).enableTabManagement).toBe(false);
      fireEvent.click(within(row).getByRole("switch"));

      expect(settingsStore.get(settingsAtom).enableTabManagement).toBe(true);
    });

    it("lets a paid Copilot Plus user turn on flagging chats waiting on them, which starts off and is tagged Plus required (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      setSettings({ ...DEFAULT_SETTINGS, isPaidUser: true });
      render(<AdvancedSettings />);

      const row = screen.getByText("Flag chats waiting on you").closest<HTMLElement>(".tw-py-4")!;
      expect(within(row).getByText("Plus required")).not.toBeNull();
      expect(
        within(row).getByText(
          /needs your attention, based on whether its last reply asks you something/
        )
      ).not.toBeNull();
      expect(settingsStore.get(settingsAtom).flagChatsWaitingOnYou).toBe(false);
      fireEvent.click(within(row).getByRole("switch"));

      expect(settingsStore.get(settingsAtom).flagChatsWaitingOnYou).toBe(true);
    });

    it("shows flagging chats waiting on you turned off and unavailable to a user without a paid Copilot Plus license (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      setSettings({ ...DEFAULT_SETTINGS, flagChatsWaitingOnYou: true });
      render(<AdvancedSettings />);

      const row = screen.getByText("Flag chats waiting on you").closest<HTMLElement>(".tw-py-4")!;
      const toggle = within(row).getByRole("switch");
      expect(within(row).getByText("Plus required")).not.toBeNull();
      expect(toggle.getAttribute("aria-checked")).toBe("false");
      expect(toggle.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(toggle);
      expect(toggle.getAttribute("aria-checked")).toBe("false");
    });
  });
});
