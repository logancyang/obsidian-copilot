import { DEFAULT_SETTINGS } from "@/constants";
import { act, fireEvent, render, screen } from "@testing-library/react";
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
const navigateToPlusPage = jest.fn<void, unknown[]>();
const checkIsPaidUser = jest.fn<Promise<boolean | undefined>, unknown[]>();
jest.mock("@/plusUtils", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useLicenseState: () => mockLicenseState,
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

const mockConfirmRemoveLicense = jest.fn<void, unknown[]>();
jest.mock("@/settings/v2/components/confirmRemoveLicense", () => ({
  confirmRemoveLicense: (...args: unknown[]) => mockConfirmRemoveLicense(...args),
}));

import { PlusSettings } from "./PlusSettings";

const ISSUE_1195 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1195";
const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

const button = (name: string) => screen.getByRole("button", { name });

const typeKey = (key: string) =>
  fireEvent.change(screen.getByLabelText("License key"), { target: { value: key } });

const applyKey = async (key: string) => {
  typeKey(key);
  await act(async () => {
    button("Apply").click();
  });
};

describe("PlusSettings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    currentSettings = { ...DEFAULT_SETTINGS };
    mockLicenseState = { status: "none" };
  });

  describe("PlusSettings()", () => {
    it("sells Plus to a free user and opens pricing with settings attribution", () => {
      render(<PlusSettings />);

      expect(screen.getByText("Current plan: Free")).toBeTruthy();
      expect(screen.queryByText("Copilot license")).toBeNull();
      fireEvent.click(button("Upgrade to Plus"));
      expect(navigateToPlusPage).toHaveBeenCalledWith("settings");
    });

    it(`shows nothing once a key works, so the page starts with its settings (${ISSUE_1200})`, () => {
      mockLicenseState = { status: "active", plan: "plus" };

      const { container } = render(<PlusSettings onSeeFeatures={jest.fn()} />);

      expect(container.textContent).toBe("");
    });

    it(`offers another key, renewing and removing when the stored key is inactive, without filling that key in (${ISSUE_1200})`, () => {
      currentSettings = { ...DEFAULT_SETTINGS, plusLicenseKey: "expired-key" };
      mockLicenseState = { status: "inactive" };
      render(<PlusSettings />);

      expect(screen.getByText("Inactive")).toBeTruthy();
      fireEvent.click(button("Renew plan"));
      expect(navigateToPlusPage).toHaveBeenCalledWith("settings");
      fireEvent.click(button("Remove"));
      expect(mockConfirmRemoveLicense).toHaveBeenCalledWith(mockApp);
      fireEvent.click(button("Enter another key"));
      expect(screen.getByLabelText<HTMLInputElement>("License key").value).toBe("");
      expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    });

    it("opens the Plus tab from a free user's card — https://github.com/Brevilabs/obsidian-copilot-private/issues/1194", () => {
      const onSeeFeatures = jest.fn();
      render(<PlusSettings onSeeFeatures={onSeeFeatures} />);

      fireEvent.click(button("on the Plus tab"));
      expect(onSeeFeatures).toHaveBeenCalledTimes(1);
    });

    it(`keeps a free user's card in place while their key is checked and after it is rejected, until they type again (${ISSUE_1200})`, async () => {
      let resolveValidation: (value: boolean) => void = () => {};
      checkIsPaidUser.mockReturnValue(
        new Promise<boolean>((resolve) => {
          resolveValidation = resolve;
        })
      );
      const { rerender } = render(<PlusSettings />);
      fireEvent.click(button("Enter license key"));
      await applyKey("wrong-key");
      mockLicenseState = { status: "inactive" };
      rerender(<PlusSettings />);

      expect(checkIsPaidUser).toHaveBeenCalledWith(mockApp, { trigger: "manual" });
      expect(screen.getByText("Current plan: Free")).toBeTruthy();
      expect(button("Apply")).toHaveProperty("disabled", true);

      await act(async () => {
        resolveValidation(false);
      });
      expect(screen.getByText("Current plan: Free")).toBeTruthy();
      expect(screen.getByRole("alert")).toBeTruthy();

      typeKey("wrong-key-2");
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it(`starts from Enter license key again when a license that worked is removed (${ISSUE_1200})`, async () => {
      checkIsPaidUser.mockResolvedValue(true);
      const { rerender } = render(<PlusSettings />);
      fireEvent.click(button("Enter license key"));
      await applyKey("key-123");
      mockLicenseState = { status: "active", plan: "plus" };
      rerender(<PlusSettings />);
      mockLicenseState = { status: "none" };
      rerender(<PlusSettings />);

      expect(button("Enter license key")).toBeTruthy();
      expect(screen.queryByLabelText("License key")).toBeNull();
    });

    it.each([
      ["with the Plus tab link on Basic", jest.fn()],
      ["with no link on the Plus tab itself", undefined],
    ])(`welcomes a key that applies, %s (${ISSUE_1195})`, async (_where, onSeeFeatures) => {
      checkIsPaidUser.mockResolvedValue(true);
      render(<PlusSettings onSeeFeatures={onSeeFeatures} />);

      fireEvent.click(button("Enter license key"));
      await applyKey("key-123");

      expect(mockWelcomeOpened.mock.calls).toEqual([[mockApp, onSeeFeatures]]);
    });

    it(`drops the Plus tools update record with the key it saves, before the license can turn active (${ISSUE_1195})`, async () => {
      currentSettings = { ...DEFAULT_SETTINGS, plusToolsMigration: true };
      checkIsPaidUser.mockReturnValue(new Promise(() => {}));
      render(<PlusSettings />);

      fireEvent.click(button("Enter license key"));
      await applyKey("key-123");

      expect(setSettings.mock.calls).toStrictEqual([
        [{ plusLicenseKey: "key-123", plusToolsMigration: undefined }],
      ]);
      expect(setSettings.mock.invocationCallOrder[0]).toBeLessThan(
        checkIsPaidUser.mock.invocationCallOrder[0]
      );
    });

    it(`puts the Plus tools update record back when the key fails to apply, since no welcome dialog replaces it (${ISSUE_1195})`, async () => {
      currentSettings = { ...DEFAULT_SETTINGS, plusToolsMigration: true };
      checkIsPaidUser.mockResolvedValue(false);
      render(<PlusSettings />);

      fireEvent.click(button("Enter license key"));
      await applyKey("expired-key");

      expect(setSettings.mock.calls).toStrictEqual([
        [{ plusLicenseKey: "expired-key", plusToolsMigration: undefined }],
        [{ plusToolsMigration: true }],
      ]);
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(mockWelcomeOpened).not.toHaveBeenCalled();
    });
  });
});
