import { type CopilotSettings, getSettings } from "@/settings/model";
import { getMiyoCustomUrl } from "@/miyo/miyoUtils";
import type { BackendId } from "@/agentMode/session/types";

const MIYO_URL_ENV = "MIYO_URL";

const EMPTY_MANAGED_ENV: Readonly<Record<string, string>> = Object.freeze({});

export function buildBuiltinSkillEnv(): Readonly<Record<string, string>> {
  const miyoUrl = getMiyoCustomUrl(getSettings());
  return miyoUrl ? { [MIYO_URL_ENV]: miyoUrl } : EMPTY_MANAGED_ENV;
}

export function getBuiltinSkillEnvRestartPolicy(
  prev: CopilotSettings,
  next: CopilotSettings,
  backendId: BackendId
): "none" | "deferred" | "immediate" {
  const ordinaryEnvChanged =
    prev.miyoConnectionMode !== next.miyoConnectionMode ||
    prev.miyoServerUrl !== next.miyoServerUrl;
  const selfHostRoutingChanged =
    backendId === "opencode" && prev.enableSelfHostMode !== next.enableSelfHostMode;
  if (!ordinaryEnvChanged && !selfHostRoutingChanged) return "none";
  if (
    selfHostRoutingChanged &&
    prev.enableSelfHostMode !== true &&
    next.enableSelfHostMode === true
  ) {
    return "immediate";
  }
  return "deferred";
}
