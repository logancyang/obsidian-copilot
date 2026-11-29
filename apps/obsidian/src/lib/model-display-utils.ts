import { ModelCapability, ProviderInfo } from "@/constants";
import type { Provider } from "@/constants";

export { err2String } from "@/errorFormat";

export interface ModelDisplayInfo {
  name: string;
  provider: string;
  displayName?: string;
  enabled?: boolean;
  believerExclusive?: boolean;
  capabilities?: ModelCapability[];
}

export function getProviderLabel(provider: string, model?: ModelDisplayInfo): string {
  const baseLabel = ProviderInfo[provider as Provider]?.label || provider;
  return baseLabel + (model?.believerExclusive && baseLabel === "Copilot" ? "(Believer)" : "");
}

export function modelSupportsVision(model: ModelDisplayInfo): boolean {
  return !!model.capabilities?.includes(ModelCapability.VISION);
}
