import type { Provider } from "@/modelManagement/types/persisted";
import type { CopilotSettings } from "@/settings/model";

type LicenseSettings = Pick<CopilotSettings, "isPaidUser" | "plusLicenseKey">;

export function isCopilotPlusLocked(settings: LicenseSettings): boolean {
  return settings.isPaidUser !== true || !settings.plusLicenseKey;
}

// A device without a license keeps the synced Copilot rows, so it never deletes them for every other
// device, and must skip them wherever a model is offered or run:
// https://github.com/Brevilabs/obsidian-copilot-private/issues/308
export function isLockedCopilotProvider(provider: Provider, settings: LicenseSettings): boolean {
  return provider.origin.kind === "copilot-plus" && isCopilotPlusLocked(settings);
}
