import { DEFAULT_SETTINGS } from "@/constants";
import { setSettings } from "@/settings/model";
import { AdvancedSettings } from "@/settings/v2/components/AdvancedSettings";
import { render, screen } from "@testing-library/react";
import React from "react";

jest.mock("@/contexts/PluginContext", () => ({ usePlugin: () => ({}) }));
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => false }));
jest.mock("@/settings/v2/components/DebuggingSupportSection", () => ({
  DebuggingSupportSection: () => null,
}));

describe("AdvancedSettings", () => {
  describe("AdvancedSettings()", () => {
    beforeEach(() => setSettings(DEFAULT_SETTINGS));

    it("starts with the page heading and what the tab is for (https://github.com/Brevilabs/obsidian-copilot-private/issues/1200)", () => {
      render(<AdvancedSettings />);

      expect(screen.getByRole("heading", { level: 2, name: "Advanced" })).toBeTruthy();
      expect(screen.getByText("Report a problem and choose what Copilot logs.")).toBeTruthy();
    });

    it("leaves AI chat status to the Plus tab (https://github.com/Brevilabs/obsidian-copilot-private/issues/1194)", () => {
      setSettings({ ...DEFAULT_SETTINGS, isPaidUser: true });
      render(<AdvancedSettings />);

      expect(screen.queryByText("AI chat status")).toBeNull();
      expect(screen.queryByText("Plus required")).toBeNull();
    });
  });
});
