import { DEFAULT_SETTINGS } from "@/constants";
import { act, render, screen } from "@testing-library/react";
import React from "react";

const setSettings = jest.fn<void, unknown[]>();
const mockApp = {};
let currentSettings = { ...DEFAULT_SETTINGS };
jest.mock("@/settings/model", () => ({
  setSettings: (...a: unknown[]) => setSettings(...a),
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook; name must match the export
  useSettingsValue: () => currentSettings,
}));

let mockLicenseState: { status: string; plan?: string } = { status: "none" };
let mockIsPaidUser: boolean | undefined = false;
const navigateToPlusPage = jest.fn<void, unknown[]>();
const checkIsPaidUser = jest.fn<Promise<boolean | undefined>, unknown[]>();
jest.mock("@/plusUtils", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useLicenseState: () => mockLicenseState,
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useIsPaidUser: () => mockIsPaidUser,
  checkIsPaidUser: (...a: unknown[]) => checkIsPaidUser(...a),
  navigateToPlusPage: (...a: unknown[]) => navigateToPlusPage(...a),
}));

jest.mock("@/context", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useApp: () => mockApp,
}));

const mockWelcomeOpened = jest.fn<void, unknown[]>();
jest.mock("@/components/modals/CopilotPlusWelcomeModal", () => ({
  CopilotPlusWelcomeModal: class {
    constructor(...args: unknown[]) {
      mockWelcomeOpened(...args);
    }
    open() {}
  },
}));

import { PlusSettings } from "./PlusSettings";

describe("PlusSettings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    currentSettings = { ...DEFAULT_SETTINGS };
    mockLicenseState = { status: "none" };
    mockIsPaidUser = false;
  });

  describe("PlusSettings()", () => {
    it("sells Plus to a free user and opens pricing with settings attribution", () => {
      render(<PlusSettings />);

      expect(screen.getByText("Current plan: Free")).toBeTruthy();
      expect(screen.queryByText("Copilot license")).toBeNull();
      screen.getByRole("button", { name: "Upgrade to Plus" }).click();
      expect(navigateToPlusPage).toHaveBeenCalledWith("settings");
    });

    it("tags the Miyo link in the license section with its surface", () => {
      mockLicenseState = { status: "active", plan: "plus" };
      mockIsPaidUser = true;

      render(<PlusSettings />);

      expect(screen.getByRole("link", { name: "Miyo" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
    });

    it("sends the paid plans link to pricing with settings attribution — https://github.com/Brevilabs/obsidian-copilot-private/issues/640", () => {
      mockLicenseState = { status: "active", plan: "plus" };
      mockIsPaidUser = true;

      render(<PlusSettings />);

      expect(screen.getByRole("link", { name: "Copilot paid plans" }).getAttribute("href")).toBe(
        "https://www.obsidiancopilot.com/pricing?utm_source=obsidian_copilot&utm_medium=settings"
      );
    });

    it("names a lifetime purchase Lifetime rather than its stored plan", () => {
      mockLicenseState = { status: "active", plan: "believer" };
      mockIsPaidUser = true;

      render(<PlusSettings />);

      expect(screen.getByText("Lifetime")).toBeTruthy();
      expect(screen.queryByText(/believer/i)).toBeNull();
    });

    it("shows a recurring plan under its own name", () => {
      mockLicenseState = { status: "active", plan: "lite" };
      mockIsPaidUser = true;

      render(<PlusSettings />);

      expect(screen.getByText("lite")).toBeTruthy();
    });

    it("reports a stored key that grants nothing as inactive, alongside the pitch", () => {
      mockLicenseState = { status: "inactive" };

      render(<PlusSettings />);

      expect(screen.getByText("Inactive")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Upgrade to Plus" })).toBeTruthy();
      expect(screen.getByPlaceholderText("Enter your license key")).toBeTruthy();
    });

    it("says nothing about a key while its validation is still in flight", async () => {
      mockLicenseState = { status: "inactive" };
      let resolveValidation: (value: boolean) => void = () => {};
      checkIsPaidUser.mockReturnValue(
        new Promise<boolean>((resolve) => {
          resolveValidation = resolve;
        })
      );

      render(<PlusSettings />);
      act(() => {
        screen.getByRole("button", { name: "Apply" }).click();
      });

      expect(checkIsPaidUser).toHaveBeenCalledWith(mockApp, { trigger: "manual" });
      expect(screen.queryByText("Inactive")).toBeNull();
      expect(screen.getByPlaceholderText("Enter your license key")).toBeTruthy();

      await act(async () => {
        resolveValidation(true);
      });

      expect(screen.getByText("Inactive")).toBeTruthy();
    });
    it("passes the Plus tab link to the card for a free and a licensed user — https://github.com/Brevilabs/obsidian-copilot-private/issues/1194", () => {
      const onSeeFeatures = jest.fn();
      const { rerender } = render(<PlusSettings onSeeFeatures={onSeeFeatures} />);
      screen.getByRole("button", { name: "See everything Plus adds" }).click();

      mockLicenseState = { status: "active", plan: "plus" };
      mockIsPaidUser = true;
      rerender(<PlusSettings onSeeFeatures={onSeeFeatures} />);
      screen.getByRole("button", { name: "See your Plus features" }).click();

      expect(onSeeFeatures).toHaveBeenCalledTimes(2);
    });

    it("welcomes a key that applies, with the Plus tab link of the tab it sits on https://github.com/Brevilabs/obsidian-copilot-private/issues/1195", async () => {
      const onSeeFeatures = jest.fn();
      mockLicenseState = { status: "inactive" };
      checkIsPaidUser.mockResolvedValue(true);
      const { rerender } = render(<PlusSettings onSeeFeatures={onSeeFeatures} />);

      await act(async () => {
        screen.getByRole("button", { name: "Apply" }).click();
      });
      rerender(<PlusSettings />);
      await act(async () => {
        screen.getByRole("button", { name: "Apply" }).click();
      });

      expect(mockWelcomeOpened.mock.calls).toEqual([
        [mockApp, onSeeFeatures],
        [mockApp, undefined],
      ]);
    });

    it("drops the Plus tools update record with the key it saves, before the license can turn active https://github.com/Brevilabs/obsidian-copilot-private/issues/1195", () => {
      currentSettings = {
        ...DEFAULT_SETTINGS,
        plusLicenseKey: "key-123",
        plusToolsMigration: true,
      };
      checkIsPaidUser.mockReturnValue(new Promise(() => {}));
      render(<PlusSettings />);

      act(() => {
        screen.getByRole("button", { name: "Enter a key" }).click();
      });
      act(() => {
        screen.getByRole("button", { name: "Apply" }).click();
      });

      expect(setSettings.mock.calls).toStrictEqual([
        [{ plusLicenseKey: "key-123", plusToolsMigration: undefined }],
      ]);
      expect(setSettings.mock.invocationCallOrder[0]).toBeLessThan(
        checkIsPaidUser.mock.invocationCallOrder[0]
      );
    });

    it("puts the Plus tools update record back when the key fails to apply, since no welcome dialog replaces it https://github.com/Brevilabs/obsidian-copilot-private/issues/1195", async () => {
      currentSettings = {
        ...DEFAULT_SETTINGS,
        plusLicenseKey: "expired-key",
        plusToolsMigration: true,
      };
      checkIsPaidUser.mockResolvedValue(false);
      render(<PlusSettings />);

      act(() => {
        screen.getByRole("button", { name: "Enter a key" }).click();
      });
      await act(async () => {
        screen.getByRole("button", { name: "Apply" }).click();
      });

      expect(setSettings.mock.calls).toStrictEqual([
        [{ plusLicenseKey: "expired-key", plusToolsMigration: undefined }],
        [{ plusToolsMigration: true }],
      ]);
      expect(screen.getByText("Invalid license key")).toBeTruthy();
      expect(mockWelcomeOpened).not.toHaveBeenCalled();
    });
  });
});
