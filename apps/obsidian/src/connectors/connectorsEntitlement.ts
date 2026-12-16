import { ensureLicenseEntitlement } from "@/entitlement/paidActions";
import {
  checkIsPaidUser,
  hasVerifiedFeature,
  isEntitlementVerificationPending,
  subscribeToEntitlementChange,
} from "@/plusUtils";
import type { App } from "obsidian";
import { useEffect, useSyncExternalStore } from "react";

export function isConnectorsEnabled(): boolean | undefined {
  // A stored token still being verified is unknown, so a Plus user's connectors never flash the upsell at startup.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/856
  if (isEntitlementVerificationPending()) return undefined;
  return hasVerifiedFeature("connectors");
}

export function useIsConnectorsEnabled(): boolean | undefined {
  return useSyncExternalStore(subscribeToEntitlementChange, isConnectorsEnabled);
}

export function ensureConnectorsEntitlement(app?: App): Promise<boolean> {
  return ensureLicenseEntitlement(app, "connectors", () => isConnectorsEnabled() !== false);
}

export function useIsConnectorsEnabledWithRecheck(app: App): boolean | undefined {
  const enabled = useIsConnectorsEnabled();
  useEffect(() => {
    // A token issued before the plan gained Connectors stays locked until the daily check, so a locked screen asks for a fresh one.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1155
    if (enabled === false) void checkIsPaidUser(app, { trigger: "refresh" });
  }, [app, enabled]);
  return enabled;
}
