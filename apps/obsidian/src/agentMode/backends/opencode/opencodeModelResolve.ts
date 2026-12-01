import { isOpencodeZenWireId } from "@/utils/opencodeModelId";
import type { CopilotSettings } from "@/settings/model";
import type { ConfiguredModel, Provider } from "@/modelManagement";
import {
  capabilitiesFromConfiguredInfo,
  isLockedCopilotProvider,
  providerNeedsSelfHostWarning,
  providerRequiresApiKey,
} from "@/modelManagement";
import type {
  BlockedModels,
  EnabledModelCredentialState,
  EnabledModelEntry,
  ModelEntry,
} from "@/agentMode/session/types";

export interface OpencodeProviderMapping {
  id: string;
  native: boolean;
}

export const COPILOT_PLUS_OPENCODE_PROVIDER_ID = "copilot-plus";

export function copilotPlusModelId(wireModelId: string | null | undefined): string | null {
  const prefix = `${COPILOT_PLUS_OPENCODE_PROVIDER_ID}/`;
  if (typeof wireModelId !== "string" || !wireModelId.startsWith(prefix)) return null;
  return wireModelId.slice(prefix.length);
}

const EMPTY_ENABLED_ENTRIES: readonly EnabledModelEntry[] = Object.freeze([]);

export function mapProviderToOpencodeId(provider: Provider): OpencodeProviderMapping | null {
  switch (provider.origin.kind) {
    case "byok": {
      const catalogProviderId = provider.origin.catalogProviderId;
      if (catalogProviderId) return { id: catalogProviderId, native: false };
      if (provider.providerType === "openai-compatible") {
        return { id: provider.providerId, native: false };
      }
      return null;
    }
    case "copilot-plus":
      return { id: COPILOT_PLUS_OPENCODE_PROVIDER_ID, native: false };
    case "agent":
      return { id: provider.providerId, native: true };
    default:
      return null;
  }
}

function opencodeWireBaseId(provider: Provider, configuredModel: ConfiguredModel): string | null {
  const mapping = mapProviderToOpencodeId(provider);
  if (!mapping) return null;
  return mapping.native ? configuredModel.info.id : `${mapping.id}/${configuredModel.info.id}`;
}

export function opencodeWireBaseIdFor(
  configuredModelId: string,
  settings: CopilotSettings
): string | null {
  const configuredModel = settings.configuredModels.find(
    (model) => model.configuredModelId === configuredModelId
  );
  if (!configuredModel) return null;
  const provider = settings.providers[configuredModel.providerId];
  if (!provider) return null;
  return opencodeWireBaseId(provider, configuredModel);
}

function credentialStateFor(provider: Provider, native: boolean): EnabledModelCredentialState {
  if (native) return "ok";
  if (providerRequiresApiKey(provider) && !provider.apiKeyKeychainId) return "missing_key";
  return "ok";
}

export function opencodeEnabledModelEntries(
  settings: CopilotSettings
): readonly EnabledModelEntry[] {
  const enabledIds = settings.backends.opencode?.enabledModels ?? [];
  if (enabledIds.length === 0) return EMPTY_ENABLED_ENTRIES;

  const modelsById = new Map<string, ConfiguredModel>();
  for (const model of settings.configuredModels) {
    modelsById.set(model.configuredModelId, model);
  }

  const out: EnabledModelEntry[] = [];
  for (const configuredModelId of enabledIds) {
    const configuredModel = modelsById.get(configuredModelId);
    if (!configuredModel) continue;
    const provider = settings.providers[configuredModel.providerId];
    if (!provider || isLockedCopilotProvider(provider, settings)) continue;
    const mapping = mapProviderToOpencodeId(provider);
    if (!mapping) continue;
    const baseModelId = opencodeWireBaseId(provider, configuredModel);
    if (!baseModelId) continue;
    const name = configuredModel.info.displayName || configuredModel.info.id;
    // opencode labels models by provider id, which is a UUID for custom endpoints;
    // a blank provider name would read worse than that UUID, so it keeps opencode's label.
    // https://github.com/logancyang/obsidian-copilot/issues/3496
    const isCustomEndpoint = provider.origin.kind === "byok" && !provider.origin.catalogProviderId;
    const providerName = provider.displayName.trim();
    out.push({
      baseModelId,
      name,
      label: isCustomEndpoint && providerName ? `${providerName}/${name}` : undefined,
      description: configuredModel.info.description,
      credentialState: credentialStateFor(provider, mapping.native),
      isFree: isOpencodeZenWireId(baseModelId),
      capabilities: capabilitiesFromConfiguredInfo(configuredModel.info),
      needsSelfHostWarning: providerNeedsSelfHostWarning(provider, settings),
    });
  }
  return out.length === 0 ? EMPTY_ENABLED_ENTRIES : out;
}

const OPENCODE_BLOCKED_REASON = "Blocked by your OpenCode settings";
const OPENCODE_BLOCKED_HINT =
  "OpenCode reports no models for this provider. Check enabled_providers, disabled_providers, and policies in your OpenCode config.";

export function opencodeBlockedModels(
  settings: CopilotSettings,
  reportedModels: ReadonlyArray<ModelEntry>
): BlockedModels | null {
  // A user's own enabled_providers, disabled_providers, or policies outrank Copilot's injected config and drop its providers.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/835
  const reportedProviderIds = new Set(reportedModels.map((m) => m.baseModelId.split("/")[0]));
  const baseModelIds = new Set<string>();
  for (const configuredModelId of settings.backends.opencode?.enabledModels ?? []) {
    const configuredModel = settings.configuredModels.find(
      (model) => model.configuredModelId === configuredModelId
    );
    const provider = configuredModel && settings.providers[configuredModel.providerId];
    if (!provider || isLockedCopilotProvider(provider, settings)) continue;
    const mapping = mapProviderToOpencodeId(provider);
    if (!configuredModel || !mapping || mapping.native) continue;
    if (reportedProviderIds.has(mapping.id)) continue;
    baseModelIds.add(`${mapping.id}/${configuredModel.info.id}`);
  }
  if (baseModelIds.size === 0) return null;
  return { baseModelIds, reason: OPENCODE_BLOCKED_REASON, hint: OPENCODE_BLOCKED_HINT };
}
