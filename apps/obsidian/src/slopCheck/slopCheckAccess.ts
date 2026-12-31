import { ensureLicenseEntitlement } from "@/entitlement/paidActions";
import {
  checkIsPaidUser,
  hasVerifiedFeature,
  isEntitlementVerificationPending,
  subscribeToEntitlementChange,
} from "@/plusUtils";
import type { App } from "obsidian";
import { useEffect, useSyncExternalStore } from "react";

// A stored license still being verified counts as access, so a Supporter who checks a note right after startup never sees the upsell.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
export const hasSlopCheck = (): boolean =>
  isEntitlementVerificationPending() || hasVerifiedFeature("preview");

export const ensureSlopCheck = (app: App): Promise<boolean> =>
  ensureLicenseEntitlement(app, "preview", hasSlopCheck);

export function useHasSlopCheck(app: App): boolean {
  const has = useSyncExternalStore(subscribeToEntitlementChange, hasSlopCheck);
  useEffect(() => {
    // A token issued before the license gained previews stays locked until the daily check, so a locked panel asks for a fresh one.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
    if (!has) void checkIsPaidUser(app, { trigger: "refresh" });
  }, [app, has]);
  return has;
}
