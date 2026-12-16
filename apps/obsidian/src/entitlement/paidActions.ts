import {
  PAID_ACTION_FEATURES,
  type EntitlementFeature,
  type PaidAction,
} from "@/entitlement/types";
import { hasVerifiedFeature, requestLicenseCheck } from "@/plusUtils";
import { getSettings, subscribeToSettingsChange } from "@/settings/model";
import { sha256 } from "@/utils/hash";
import type { App } from "obsidian";

type UsageAction = "teammate_chat" | "connector_tool_use";

async function checkAction(app: App, trigger: PaidAction) {
  const { plusLicenseKey, userId } = getSettings();
  if (!plusLicenseKey) return { allowed: false, refreshed: false };
  const result = await requestLicenseCheck(app, { trigger });
  const current = getSettings();
  const allowed =
    current.plusLicenseKey === plusLicenseKey &&
    current.userId === userId &&
    result.isValid !== false &&
    hasVerifiedFeature(PAID_ACTION_FEATURES[trigger]);
  return { allowed, refreshed: allowed && result.isValid === true };
}

export async function authorizePaidAction(
  app: App,
  action: Exclude<PaidAction, UsageAction>
): Promise<boolean> {
  return (await checkAction(app, action)).allowed;
}

interface UsageStamp {
  scope: string;
  expiresAt: number;
}

// With a license key, validate on every feature entry to pick up newly granted access.
// Only a missing grant waits. Use createLicensedActionGate for repeated messages and tool calls.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/834
export async function ensureLicenseEntitlement(
  app: App | undefined,
  feature: EntitlementFeature,
  isGranted: () => boolean
): Promise<boolean> {
  const granted = isGranted();
  const check = requestLicenseCheck(app, { trigger: feature });
  if (granted) return true;
  await check;
  return isGranted();
}

// Chat and tools require a live local grant on every use. Share in-flight checks and
// skip repeat refreshes per action until midnight or expiry to avoid a request per call.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/834
export function createLicensedActionGate(app: App, action: UsageAction) {
  const key = `copilot-usage-authorization:${action}`;
  const isEnabled = () => hasVerifiedFeature(PAID_ACTION_FEATURES[action]);
  let success: UsageStamp | undefined;
  let pending: { scope: string; check: Promise<void> } | undefined;
  try {
    const stored = app.loadLocalStorage(key);
    if (
      stored &&
      typeof stored === "object" &&
      "scope" in stored &&
      typeof stored.scope === "string" &&
      "expiresAt" in stored &&
      typeof stored.expiresAt === "number"
    ) {
      success = { scope: stored.scope, expiresAt: stored.expiresAt };
    }
  } catch {
    success = undefined;
  }

  function save(stamp: UsageStamp | undefined): void {
    success = stamp;
    try {
      app.saveLocalStorage(key, stamp ?? null);
    } catch {
      // A device without writable storage can still reuse the authorization during this session.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1077
    }
  }

  const dispose = subscribeToSettingsChange((prev, next) => {
    if (
      prev.plusLicenseKey !== next.plusLicenseKey ||
      prev.userId !== next.userId ||
      (prev.entitlementToken !== next.entitlementToken && !isEnabled())
    ) {
      pending = undefined;
      save(undefined);
    }
  });

  function refresh(): Promise<void> {
    if (!isEnabled()) return Promise.resolve();
    const { plusLicenseKey, userId } = getSettings();
    const scope = sha256(JSON.stringify([userId, plusLicenseKey, new Date().toDateString()]));
    if (success?.scope === scope && success.expiresAt > Date.now()) return Promise.resolve();
    if (pending?.scope === scope) return pending.check;

    // A cached grant permits offline use, but only a successful refresh can suppress the next check.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/834
    const check = checkAction(app, action)
      .then(({ refreshed }) => {
        if (pending?.check !== check || !refreshed || !isEnabled()) return;
        save({ scope, expiresAt: getSettings().entitlementExpiresAt });
      })
      .finally(() => {
        if (pending?.check === check) pending = undefined;
      });
    pending = { scope, check };
    return check;
  }
  return { isEnabled, refresh, dispose };
}
