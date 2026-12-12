import { verifyEntitlement, type EntitlementFeature } from "@/entitlement";
import {
  applyEntitlement,
  checkIsPaidUser,
  turnOffPaid,
  verifyCachedEntitlement,
} from "@/plusUtils";
import { setSettings } from "@/settings/model";
import * as obsidian from "obsidian";

export type HomeLayoutAccess =
  | "supporter"
  | "plus-without-new-home"
  | "free"
  | "unverified"
  | "expired";

export type LicenseRefreshAnswer =
  | "no network"
  | "license refused"
  | "renewed with navigation_v2"
  | "renewed without navigation_v2";

const setRequestUrlImpl = (obsidian as unknown as { __setRequestUrlImpl: (impl: unknown) => void })
  .__setRequestUrlImpl;

const REFUSED_LICENSE_RESPONSE = {
  status: 403,
  json: {
    detail: {
      status: 403,
      error: "FORBIDDEN",
      message: "NO_PERMISSION",
      reason: "Invalid license key",
    },
  },
};

const STORED_TOKEN = "stored-entitlement-token";
const WITH_NEW_HOME: EntitlementFeature[] = ["multi_agent", "navigation_v2"];
const WITHOUT_NEW_HOME: EntitlementFeature[] = ["multi_agent"];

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

export async function setHomeLayoutAccess(access: HomeLayoutAccess): Promise<void> {
  setSettings({ userId: "user-1", plusLicenseKey: "license-key", entitlementToken: "" });
  await verifyCachedEntitlement();
  if (access === "free") {
    setSettings({ plusLicenseKey: "" });
    return;
  }
  if (access === "expired") {
    jest.mocked(verifyEntitlement).mockResolvedValue(null);
    setSettings({
      isPaidUser: true,
      entitlementToken: STORED_TOKEN,
      entitlementExpiresAt: Date.now() - 60_000,
    });
    await verifyCachedEntitlement();
    return;
  }
  mockSignedClaims(access === "plus-without-new-home" ? WITHOUT_NEW_HOME : WITH_NEW_HOME);
  setSettings({ entitlementToken: STORED_TOKEN });
  if (access === "unverified") return;
  await verifyCachedEntitlement();
}

export async function verifyStoredToken(grantsNewHome: boolean): Promise<void> {
  mockSignedClaims(grantsNewHome ? WITH_NEW_HOME : WITHOUT_NEW_HOME);
  await verifyCachedEntitlement();
}

export async function refreshStoredLicense(answer: LicenseRefreshAnswer): Promise<void> {
  if (answer === "no network") {
    setRequestUrlImpl(jest.fn().mockRejectedValue(new Error("offline")));
  } else if (answer === "license refused") {
    setRequestUrlImpl(jest.fn().mockResolvedValue(REFUSED_LICENSE_RESPONSE));
  } else {
    mockSignedClaims(answer === "renewed with navigation_v2" ? WITH_NEW_HOME : WITHOUT_NEW_HOME);
    setRequestUrlImpl(
      jest.fn().mockResolvedValue({
        status: 200,
        json: { entitlement: "renewed-entitlement-token", plan: "supporter" },
      })
    );
  }
  await checkIsPaidUser(undefined, { trigger: "refresh" });
}

export async function applyLicense(grantsNewHome: boolean): Promise<void> {
  setSettings({ userId: "user-1", plusLicenseKey: "license-key" });
  mockSignedClaims(grantsNewHome ? WITH_NEW_HOME : WITHOUT_NEW_HOME);
  await applyEntitlement("license-entitlement-token");
}

export function removeLicense(): void {
  setSettings({ plusLicenseKey: "" });
  turnOffPaid();
}
