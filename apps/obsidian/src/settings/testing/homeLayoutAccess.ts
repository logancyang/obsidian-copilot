import { verifyEntitlement, type EntitlementFeature } from "@/entitlement";
import { applyEntitlement, turnOffPaid, verifyCachedEntitlement } from "@/plusUtils";
import { setSettings } from "@/settings/model";

export type HomeLayoutAccess = "supporter" | "plus-without-new-home" | "free" | "unverified";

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
  mockSignedClaims(access === "plus-without-new-home" ? WITHOUT_NEW_HOME : WITH_NEW_HOME);
  setSettings({ entitlementToken: STORED_TOKEN });
  if (access === "unverified") return;
  await verifyCachedEntitlement();
}

export async function verifyStoredToken(grantsNewHome: boolean): Promise<void> {
  mockSignedClaims(grantsNewHome ? WITH_NEW_HOME : WITHOUT_NEW_HOME);
  await verifyCachedEntitlement();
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
