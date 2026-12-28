import { BYOK_DEFAULT_AUTO_ENROLL, type CopilotPlusModelChoices } from "@/modelManagement";
import type { CopilotSettings } from "@/settings/model";

export function planCopilotPlusModelChoiceSeed(
  settings: Pick<CopilotSettings, "providers" | "configuredModels" | "backends">
): CopilotPlusModelChoices | null {
  const plusProviderIds = new Set(
    Object.values(settings.providers)
      .filter((provider) => provider.origin.kind === "copilot-plus")
      .map((provider) => provider.providerId)
  );
  const plusModels = settings.configuredModels.filter(
    (model) => plusProviderIds.has(model.providerId) && !model.info.isEmbedding
  );
  if (plusModels.length === 0) return null;

  const choices: CopilotPlusModelChoices = {};
  for (const backend of BYOK_DEFAULT_AUTO_ENROLL) {
    const enabled = new Set(settings.backends[backend]?.enabledModels ?? []);
    choices[backend] = Object.fromEntries(
      plusModels.map((model) => [model.info.id, enabled.has(model.configuredModelId)])
    );
  }
  return choices;
}
