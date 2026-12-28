import {
  ensureConnectorsEntitlement,
  isConnectorsEnabled,
  useIsConnectorsEnabled,
  useIsConnectorsEnabledWithRecheck,
} from "@/connectors/connectorsEntitlement";
import { verifyEntitlement, type EntitlementFeature } from "@/entitlement";
import { verifyCachedEntitlement } from "@/plusUtils";
import { setSettings } from "@/settings/model";
import { act, renderHook } from "@testing-library/react";

jest.mock("@/entitlement");

const mockValidateLicenseKey = jest.fn<Promise<unknown>, [unknown, Record<string, unknown>]>();
jest.mock("@/LLMProviders/brevilabsClient", () => ({
  BrevilabsClient: {
    getInstance: () => ({
      validateLicenseKey: (app: unknown, context: Record<string, unknown>) =>
        mockValidateLicenseKey(app, context),
    }),
  },
}));

function mockSignedClaims(features: EntitlementFeature[]): void {
  jest.mocked(verifyEntitlement).mockResolvedValue({
    user_id: "user-1",
    plan: "supporter",
    tier: "plus",
    features,
    iat: 0,
    exp: 9_999_999_999,
  });
}

async function storeToken(features: EntitlementFeature[] | null, verify = true): Promise<void> {
  setSettings({ userId: "user-1", plusLicenseKey: "license-key", entitlementToken: "" });
  await verifyCachedEntitlement();
  if (!features) return;
  mockSignedClaims(features);
  setSettings({ entitlementToken: "stored-entitlement-token" });
  if (verify) await verifyCachedEntitlement();
}

describe("connectorsEntitlement", () => {
  beforeEach(() => {
    mockValidateLicenseKey.mockReset().mockResolvedValue({ isValid: undefined });
  });

  describe("isConnectorsEnabled()", () => {
    it.each([
      {
        who: "a Plus user whose token carries connectors",
        features: ["connectors"],
        expected: true,
      },
      { who: "a Plus user without connectors", features: ["multi_agent"], expected: false },
      { who: "a free user", features: null, expected: false },
    ] as const)("is $expected for $who", async ({ features, expected }) => {
      await storeToken(features ? [...features] : null);

      expect(isConnectorsEnabled()).toBe(expected);
    });

    it("is unknown (undefined) while the stored token is still being verified at startup", async () => {
      await storeToken(["connectors"], false);

      expect(isConnectorsEnabled()).toBeUndefined();
    });
  });

  describe("useIsConnectorsEnabled()", () => {
    it("unlocks when the stored token finishes verifying", async () => {
      await storeToken(["connectors"], false);
      const { result } = renderHook(() => useIsConnectorsEnabled());
      expect(result.current).toBeUndefined();

      await act(() => verifyCachedEntitlement());

      expect(result.current).toBe(true);
    });
  });

  describe("useIsConnectorsEnabledWithRecheck()", () => {
    const RECHECK_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1155";

    it(`asks the server for a fresh license once when Connectors shows locked, and unlocks when the new token grants connectors (${RECHECK_ISSUE})`, async () => {
      await storeToken(["multi_agent"]);
      let check: Promise<unknown> = Promise.resolve();
      mockValidateLicenseKey.mockImplementation(() => {
        check = (async () => {
          mockSignedClaims(["multi_agent", "connectors"]);
          setSettings({ entitlementToken: "fresh-entitlement-token" });
          await verifyCachedEntitlement();
          return { isValid: true };
        })();
        return check;
      });
      const app = {} as never;

      const { result, rerender } = renderHook(() => useIsConnectorsEnabledWithRecheck(app));
      rerender();
      await act(() => check);

      expect(mockValidateLicenseKey).toHaveBeenCalledTimes(1);
      expect(mockValidateLicenseKey).toHaveBeenCalledWith(app, { trigger: "refresh" });
      expect(result.current).toBe(true);
    });

    it(`keeps Connectors locked when the fresh license still lacks connectors (${RECHECK_ISSUE})`, async () => {
      await storeToken(["multi_agent"]);
      const check = Promise.resolve({ isValid: true });
      mockValidateLicenseKey.mockReturnValue(check);

      const { result } = renderHook(() => useIsConnectorsEnabledWithRecheck({} as never));
      await act(() => check);

      expect(result.current).toBe(false);
    });

    it.each([
      { state: "unlocked", features: ["connectors"], verify: true },
      { state: "still verifying its stored token", features: ["connectors"], verify: false },
    ] as const)(
      "sends no license check while Connectors is $state",
      async ({ features, verify }) => {
        await storeToken([...features], verify);

        renderHook(() => useIsConnectorsEnabledWithRecheck({} as never));

        expect(mockValidateLicenseKey).not.toHaveBeenCalled();
      }
    );
  });

  describe("ensureConnectorsEntitlement()", () => {
    it("allows a Plus user and reports the license check with the connectors trigger", async () => {
      await storeToken(["connectors"]);
      const app = {} as never;

      await expect(ensureConnectorsEntitlement(app)).resolves.toBe(true);
      expect(mockValidateLicenseKey).toHaveBeenCalledWith(app, { trigger: "connectors" });
    });

    it("lets setup proceed during startup verification while a license check runs (https://github.com/Brevilabs/obsidian-copilot-private/issues/856)", async () => {
      await storeToken(["connectors"], false);
      mockValidateLicenseKey.mockReturnValue(new Promise(() => {}));
      await expect(ensureConnectorsEntitlement()).resolves.toBe(true);
      expect(mockValidateLicenseKey).toHaveBeenCalledWith(undefined, { trigger: "connectors" });
    });

    it("keeps only verified Connector access when validation fails (https://github.com/Brevilabs/obsidian-copilot-private/issues/834)", async () => {
      mockValidateLicenseKey.mockRejectedValue(new Error("offline"));
      await storeToken(["connectors"]);
      await expect(ensureConnectorsEntitlement()).resolves.toBe(true);
      await storeToken(["multi_agent"]);
      await expect(ensureConnectorsEntitlement()).resolves.toBe(false);
    });

    it("blocks a token without connectors when the license check returns no grant", async () => {
      await storeToken(["multi_agent"]);

      await expect(ensureConnectorsEntitlement()).resolves.toBe(false);
    });
  });
});
