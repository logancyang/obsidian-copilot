import { authorizePaidAction, createUsageGate } from "@/entitlement/paidActions";
import type { App } from "obsidian";

const mockValidate = jest.fn<Promise<{ isValid: boolean | undefined }>, unknown[]>();
const mockGrant = jest.fn<boolean, [string]>();
const mockSettings = { userId: "user", plusLicenseKey: "secret-license", entitlementExpiresAt: 0 };
type Settings = typeof mockSettings;
const mockSubscribe = jest.fn<() => void, [(prev: Settings, next: Settings) => void]>(() =>
  jest.fn()
);
jest.mock("@/settings/model", () => ({
  getSettings: () => mockSettings,
  subscribeToSettingsChange: (listener: (prev: Settings, next: Settings) => void) =>
    mockSubscribe(listener),
}));
jest.mock("@/plusUtils", () => ({
  hasVerifiedFeature: (feature: string) => mockGrant(feature),
  requestLicenseCheck: (...args: unknown[]): Promise<unknown> => mockValidate(...args),
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/834";
const KEY = "https://github.com/Brevilabs/obsidian-copilot-private/issues/307";

function device() {
  const values = new Map<string, unknown>();
  return {
    loadLocalStorage: (key: string) => values.get(key),
    saveLocalStorage: jest.fn((key: string, value: unknown) => values.set(key, value)),
  } as unknown as App;
}

describe("paidActions", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 14, 23, 59));
    mockSettings.plusLicenseKey = "secret-license";
    mockSettings.entitlementExpiresAt = Date.now() + 86400000;
    mockValidate.mockReset().mockResolvedValue({ isValid: true });
    mockGrant.mockReset().mockReturnValue(true);
  });
  afterEach(() => jest.useRealTimers());

  describe("authorizePaidAction()", () => {
    it.each([
      ["ai_boost_attempt", "search_ai_boost"],
      ["ai_boost_enable", "search_ai_boost"],
      ["teammate_create", "custom_agents"],
      ["connector_activate", "connectors"],
    ] as const)(
      "checks %s against %s and sends only the action (" + ISSUE + ")",
      async (action, feature) => {
        const app = device();
        mockGrant.mockImplementation((grant) => grant === feature);
        expect(await authorizePaidAction(app, action)).toBe(true);
        expect(mockValidate.mock.calls).toEqual([[app, { trigger: action }]]);
        mockGrant.mockReturnValue(false);
        expect(await authorizePaidAction(app, action)).toBe(false);
      }
    );
    it(`keeps keyless and replaced licenses out of the authorization (${KEY})`, async () => {
      mockSettings.plusLicenseKey = "";
      expect(await authorizePaidAction(device(), "ai_boost_attempt")).toBe(false);
      expect(mockValidate).not.toHaveBeenCalled();
      mockSettings.plusLicenseKey = "one";
      const pending = authorizePaidAction(device(), "teammate_create");
      mockSettings.plusLicenseKey = "two";
      expect(await pending).toBe(false);
    });
  });

  describe("createUsageGate()", () => {
    it(`shares one successful chat refresh across sends and restarts until local midnight, independently per device and action (${ISSUE})`, async () => {
      const app = device();
      const chat = createUsageGate(app, "teammate_chat");
      await Promise.all([chat.refresh(), chat.refresh()]);
      await chat.refresh();
      await createUsageGate(app, "teammate_chat").refresh();
      expect(mockValidate.mock.calls).toEqual([[app, { trigger: "teammate_chat" }]]);
      expect(JSON.stringify(jest.mocked(app.saveLocalStorage).mock.calls)).not.toContain(
        "secret-license"
      );
      await createUsageGate(device(), "teammate_chat").refresh();
      await createUsageGate(app, "connector_tool_use").refresh();
      expect(mockValidate).toHaveBeenLastCalledWith(app, { trigger: "connector_tool_use" });
      expect(mockGrant).toHaveBeenLastCalledWith("connectors");
      jest.setSystemTime(new Date(2026, 11, 15, 0, 0));
      await chat.refresh();
      expect(mockValidate).toHaveBeenCalledTimes(4);
    });
    it(`enforces live grants and invalidates a success on expiry or key replacement (${KEY})`, async () => {
      const app = device();
      const chat = createUsageGate(app, "teammate_chat");
      mockSettings.entitlementExpiresAt = Date.now() + 100;
      await chat.refresh();
      mockGrant.mockReturnValue(false);
      expect(chat.isEnabled()).toBe(false);
      await chat.refresh();
      expect(mockValidate).toHaveBeenCalledTimes(1);
      jest.setSystemTime(Date.now() + 101);
      mockGrant.mockReturnValue(true);
      mockSettings.entitlementExpiresAt = Date.now() + 5000;
      await chat.refresh();
      mockSettings.plusLicenseKey = "new-key";
      await chat.refresh();
      expect(mockValidate).toHaveBeenCalledTimes(3);
    });
    it(`keeps a successful authorization in memory if the device storage fails (${ISSUE})`, async () => {
      const app = device();
      const fail = () => {
        throw new Error("Storage unavailable");
      };
      app.loadLocalStorage = fail;
      app.saveLocalStorage = fail;
      const chat = createUsageGate(app, "teammate_chat");
      await chat.refresh();
      await chat.refresh();
      expect(mockValidate).toHaveBeenCalledTimes(1);
    });
    it(`discards a daily success when the user signs out and returns to the same license (${KEY})`, async () => {
      const app = device();
      const chat = createUsageGate(app, "teammate_chat");
      await chat.refresh();
      const changed = mockSubscribe.mock.calls.at(-1)![0];
      const signedOut = { ...mockSettings, plusLicenseKey: "" };
      changed(mockSettings, signedOut);
      changed(signedOut, mockSettings);
      await createUsageGate(app, "teammate_chat").refresh();
      expect(mockValidate).toHaveBeenCalledTimes(2);
    });
    it(`does not stamp stale, denied, unreachable or ungranted checks as successes (${KEY})`, async () => {
      const app = device();
      const chat = createUsageGate(app, "teammate_chat");
      const stale = chat.refresh();
      mockSettings.plusLicenseKey = "next";
      await stale;
      mockValidate
        .mockResolvedValueOnce({ isValid: undefined })
        .mockResolvedValueOnce({ isValid: false });
      await chat.refresh();
      await chat.refresh();
      const revoked = chat.refresh();
      mockGrant.mockReturnValue(false);
      await revoked;
      expect(app.saveLocalStorage).not.toHaveBeenCalled();
      mockGrant.mockReturnValue(true);
      await chat.refresh();
      await chat.refresh();
      expect(mockValidate).toHaveBeenCalledTimes(5);
    });
  });
});
