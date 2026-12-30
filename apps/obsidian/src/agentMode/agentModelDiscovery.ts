import { logError, logInfo } from "@/logger";
import type CopilotPlugin from "@/main";
import { isOpencodeLocalProviderId } from "@/utils/opencodeModelId";
import type { AgentType, ModelManagementApi, Provider, ProviderType } from "@/modelManagement";
import {
  listBackendDescriptors,
  mapProviderToOpencodeId,
  partitionOpencodeOnlyWireIds,
  type AgentSessionManager,
  type BackendDescriptor,
  type BackendId,
} from "@/agentMode";

const PROVIDER_TYPE_BY_AGENT: Record<AgentType, ProviderType> = {
  claude: "anthropic",
  codex: "openai-compatible",
  opencode: "openai-compatible",
};

export function wireAgentModelDiscovery(
  plugin: CopilotPlugin,
  manager: AgentSessionManager
): () => void {
  const lastEnrolled = new Map<BackendId, string>();
  const inFlight = new Map<BackendId, Promise<void>>();
  let disposed = false;

  const runForBackend = (descriptor: BackendDescriptor): void => {
    const catalog = manager.getCachedModelCatalog(descriptor.id);
    const reported = reportedModels(catalog);
    if (reported === null) return;

    const signature = JSON.stringify(reported);
    if (lastEnrolled.get(descriptor.id) === signature) return;

    const prior = inFlight.get(descriptor.id) ?? Promise.resolve();
    const run = prior
      .catch(() => undefined)
      .then(async () => {
        if (disposed) return;
        await enrollBackend(plugin.modelManagement, descriptor, reported);
        lastEnrolled.set(descriptor.id, signature);
      })
      .catch((err) => {
        logError(`[AgentMode] model discovery enroll failed for ${descriptor.id}`, err);
      })
      .finally(() => {
        if (inFlight.get(descriptor.id) === run) inFlight.delete(descriptor.id);
      });
    inFlight.set(descriptor.id, run);
  };

  const onCacheUpdate = (): void => {
    if (disposed) return;
    for (const descriptor of listBackendDescriptors()) {
      runForBackend(descriptor);
    }
  };

  const unsubscribe = manager.subscribeModelCache(onCacheUpdate);
  onCacheUpdate();

  return () => {
    disposed = true;
    unsubscribe();
  };
}

async function enrollBackend(
  api: ModelManagementApi,
  descriptor: BackendDescriptor,
  reported: readonly ReportedModel[]
): Promise<void> {
  const agentType = descriptor.id as AgentType;
  const reportedWireIds = reported.map((r) => r.wireId);
  const wireModelIds =
    descriptor.id === "opencode" ? suppressManagedOpencode(api, reportedWireIds) : reportedWireIds;

  const resolvedModelIds: Record<string, string> = {};
  const fallbackDisplayNames: Record<string, string> = {};
  const fallbackDescriptions: Record<string, string> = {};
  for (const r of reported) {
    // A Claude alias can change targets while its label stays the same. https://github.com/Brevilabs/obsidian-copilot-private/issues/1125
    if (r.resolvedModelId) resolvedModelIds[r.wireId] = r.resolvedModelId;
    if (r.name) fallbackDisplayNames[r.wireId] = r.name;
    if (r.description) fallbackDescriptions[r.wireId] = r.description;
  }

  if (wireModelIds.length === 0) {
    logInfo(
      `[AgentMode] model discovery: empty model list for ${agentType} — ` +
        `skipping enroll/sync (transient or fully-suppressed probe)`
    );
    return;
  }

  const existing = api.providerRegistry
    .listByOrigin("agent")
    .find((p) => p.origin.kind === "agent" && p.origin.agentType === agentType);

  const models = {
    agentType,
    wireModelIds,
    resolvedModelIds,
    fallbackDisplayNames,
    fallbackDescriptions,
  };
  if (existing) {
    // OpenCode cannot list LM Studio's or Ollama's models while that server is off, and a model
    // missing from the sync is forgotten, so it would come back turned off.
    // https://github.com/logancyang/obsidian-copilot/issues/4918
    await api.setup.agent.syncAgentModels(
      descriptor.id === "opencode"
        ? {
            ...models,
            wireModelIds: suppressManagedOpencode(api, [
              ...reportedWireIds,
              ...enabledLocalServerWireIds(api),
            ]),
          }
        : models
    );
    return;
  }

  const autoEnrollModelIds = descriptor.initialEnabledModels(
    wireModelIds.map((baseModelId) => ({
      baseModelId,
      name: fallbackDisplayNames[baseModelId] ?? "",
    }))
  );

  const result = await api.setup.agent.registerAgentProvider({
    ...models,
    providerType: PROVIDER_TYPE_BY_AGENT[agentType],
    displayName: descriptor.displayName,
    apiKey: null,
    autoEnrollModelIds,
  });

  logInfo(
    `[AgentMode] model discovery: first enrollment for ${agentType} — ` +
      `${result.configuredModelIds.length} model(s) configured, ` +
      `${autoEnrollModelIds.length} enabled`
  );
}

function suppressManagedOpencode(api: ModelManagementApi, reported: readonly string[]): string[] {
  const byokAndPlus = [
    ...api.providerRegistry.listByOrigin("byok"),
    ...api.providerRegistry.listByOrigin("copilot-plus"),
  ];
  const managed = buildManagedOpencodeProviderIds(byokAndPlus);
  return partitionOpencodeOnlyWireIds(reported, managed);
}

function enabledLocalServerWireIds(api: ModelManagementApi): string[] {
  return api.backendConfigRegistry.resolveEnabled("opencode").flatMap((entry) => {
    if (entry.state !== "ok" || entry.provider.origin.kind !== "agent") return [];
    const wireId = entry.configuredModel.info.id;
    return isOpencodeLocalProviderId(wireId.split("/")[0]) ? [wireId] : [];
  });
}

export function buildManagedOpencodeProviderIds(
  byokAndPlusProviders: readonly Provider[]
): Set<string> {
  const managed = new Set<string>();
  for (const provider of byokAndPlusProviders) {
    if (provider.origin.kind === "agent") continue;
    const mapping = mapProviderToOpencodeId(provider);
    if (!mapping) continue;
    managed.add(mapping.id);
  }
  return managed;
}

interface ReportedModel {
  wireId: string;
  resolvedModelId?: string;
  name: string;
  description?: string;
}

function reportedModels(
  catalog: ReturnType<AgentSessionManager["getCachedModelCatalog"]>
): ReportedModel[] | null {
  if (!catalog?.availableModels) return null;
  return catalog.availableModels.map((m) => ({
    wireId: m.baseModelId,
    resolvedModelId: m.resolvedModelId,
    name: m.name,
    description: m.description,
  }));
}
