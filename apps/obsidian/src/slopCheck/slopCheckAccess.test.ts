import { ensureLicenseEntitlement } from "@/entitlement/paidActions";
import {
  checkIsPaidUser,
  hasVerifiedFeature,
  isEntitlementVerificationPending,
  subscribeToEntitlementChange,
} from "@/plusUtils";
import { ensureSlopCheck, hasSlopCheck, useHasSlopCheck } from "@/slopCheck/slopCheckAccess";
import { act, renderHook } from "@testing-library/react";
import type { App } from "obsidian";

jest.mock("@/entitlement/paidActions", () => ({ ensureLicenseEntitlement: jest.fn() }));
jest.mock("@/plusUtils", () => ({
  checkIsPaidUser: jest.fn(),
  hasVerifiedFeature: jest.fn(),
  isEntitlementVerificationPending: jest.fn(),
  subscribeToEntitlementChange: jest.fn(() => () => {}),
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const app = {} as App;

describe("slopCheckAccess", () => {
  beforeEach(() => {
    jest.mocked(checkIsPaidUser).mockReset().mockResolvedValue(undefined);
    jest.mocked(hasVerifiedFeature).mockReset().mockReturnValue(false);
    jest.mocked(isEntitlementVerificationPending).mockReset().mockReturnValue(false);
  });

  describe("hasSlopCheck()", () => {
    it("is true for a license that includes previews", () => {
      expect(hasSlopCheck()).toBe(false);
      jest.mocked(hasVerifiedFeature).mockImplementation((feature) => feature === "preview");
      expect(hasSlopCheck()).toBe(true);
    });

    it(`counts a license that is still being verified as access (${ISSUE})`, () => {
      jest.mocked(isEntitlementVerificationPending).mockReturnValue(true);
      expect(hasSlopCheck()).toBe(true);
    });
  });

  describe("ensureSlopCheck()", () => {
    it("asks Brevilabs about previews when this device can't tell", async () => {
      jest.mocked(ensureLicenseEntitlement).mockResolvedValue(true);
      await expect(ensureSlopCheck(app)).resolves.toBe(true);
      expect(ensureLicenseEntitlement).toHaveBeenCalledWith(app, "preview", hasSlopCheck);
    });
  });

  describe("useHasSlopCheck()", () => {
    it(`asks for a fresh license once while locked, and unlocks when it arrives (${ISSUE})`, () => {
      const { result } = renderHook(() => useHasSlopCheck(app));
      expect(result.current).toBe(false);
      expect(checkIsPaidUser).toHaveBeenCalledTimes(1);
      expect(checkIsPaidUser).toHaveBeenCalledWith(app, { trigger: "refresh" });
      jest.mocked(hasVerifiedFeature).mockReturnValue(true);
      act(() => jest.mocked(subscribeToEntitlementChange).mock.lastCall![0]());
      expect(result.current).toBe(true);
      expect(checkIsPaidUser).toHaveBeenCalledTimes(1);
    });
  });
});
