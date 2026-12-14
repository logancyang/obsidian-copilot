import { logWarn } from "@/logger";

import type { CatalogDownloadService } from "@/modelManagement/catalog/CatalogDownloadService";
import type { ModelManagementCoordinator } from "@/modelManagement/createModelManagement";
import type { ModelInfo, ProviderType } from "@/modelManagement/types/catalog";
import type { AgentType, ConfiguredModel, Provider } from "@/modelManagement/types/persisted";
import type { BackendConfigRegistry } from "@/modelManagement/backends/BackendConfigRegistry";
import type { ConfiguredModelRegistry } from "@/modelManagement/models/ConfiguredModelRegistry";
import type { ProviderRegistry } from "@/modelManagement/providers/ProviderRegistry";

export interface RegisterAgentProviderInput extends SyncAgentModelsInput {
  providerType: ProviderType;
  displayName: string;
  baseUrl?: string;
  apiKey?: string | null;
  extras?: Record<string, unknown>;
  autoEnrollModelIds?: readonly string[];
}

export interface SyncAgentModelsInput {
  agentType: AgentType;
  wireModelIds: readonly string[];
  resolvedModelIds?: Record<string, string>;
  fallbackDisplayNames?: Record<string, string>;
  fallbackDescriptions?: Record<string, string>;
}

export interface AgentSetupResult {
  providerId: string;
  configuredModelIds: string[];
}

export interface AgentSyncResult {
  added: string[];
  removed: string[];
}

const ENROLL_NONE: readonly string[] = Object.freeze([]);

export class AgentSetupApi {
  readonly #providers: ProviderRegistry;
  readonly #models: ConfiguredModelRegistry;
  readonly #backends: BackendConfigRegistry;
  readonly #catalog: CatalogDownloadService;
  readonly #coordinator: ModelManagementCoordinator;

  constructor(
    providerRegistry: ProviderRegistry,
    configuredModelRegistry: ConfiguredModelRegistry,
    backendConfigRegistry: BackendConfigRegistry,
    catalogService: CatalogDownloadService,
    coordinator: ModelManagementCoordinator
  ) {
    this.#providers = providerRegistry;
    this.#models = configuredModelRegistry;
    this.#backends = backendConfigRegistry;
    this.#catalog = catalogService;
    this.#coordinator = coordinator;
  }

  async registerAgentProvider(input: RegisterAgentProviderInput): Promise<AgentSetupResult> {
    const existing = this.#findAgentProvider(input.agentType, input.providerType);

    let providerId: string;
    if (existing) {
      providerId = existing.providerId;
      await this.#providers.update(providerId, {
        displayName: input.displayName,
        baseUrl: input.baseUrl,
        extras: input.extras,
      });
    } else {
      providerId = await this.#providers.add({
        providerType: input.providerType,
        displayName: input.displayName,
        baseUrl: input.baseUrl,
        origin: { kind: "agent", agentType: input.agentType },
        extras: input.extras,
        requiresApiKey: false,
      });
    }

    if (input.apiKey != null) {
      await this.#providers.setApiKey(providerId, input.apiKey);
    }

    const infos = await this.#resolveModelInfos(input.providerType, input);
    const { added, removed } = await this.#reconcileModels(input.agentType, providerId, infos, {
      autoEnrollModelIds: input.autoEnrollModelIds,
    });

    const addedByWireId = new Map(added.map((a) => [a.wireId, a.configuredModelId]));
    const configuredModelIds: string[] = [];
    for (const info of infos) {
      const fromAdd = addedByWireId.get(info.id);
      if (fromAdd) {
        configuredModelIds.push(fromAdd);
        continue;
      }
      const surviving = this.#models.getByWireId(providerId, info.id);
      if (surviving) configuredModelIds.push(surviving.configuredModelId);
    }

    void removed;
    return { providerId, configuredModelIds };
  }

  async syncAgentModels(input: SyncAgentModelsInput): Promise<AgentSyncResult> {
    const providers = this.#listAgentProviders(input.agentType);
    if (providers.length === 0) {
      return { added: [], removed: [] };
    }

    if (providers.length === 1) {
      const provider = providers[0];
      const infos = await this.#resolveModelInfos(
        provider.providerType,
        input,
        provider.providerId
      );
      const { added, removed } = await this.#reconcileModels(
        input.agentType,
        provider.providerId,
        infos,
        { autoEnrollModelIds: ENROLL_NONE }
      );
      return {
        added: added.map((a) => a.configuredModelId),
        removed: removed.map((r) => r.configuredModelId),
      };
    }

    const addedAll: string[] = [];
    const removedAll: string[] = [];
    const wireIdSet = new Set(input.wireModelIds);
    for (const provider of providers) {
      const ownedWireIds: string[] = [];
      for (const wireId of wireIdSet) {
        if (this.#models.getByWireId(provider.providerId, wireId)) {
          ownedWireIds.push(wireId);
        }
      }
      const infos = await this.#resolveModelInfos(
        provider.providerType,
        { ...input, wireModelIds: ownedWireIds },
        provider.providerId
      );
      const { added, removed } = await this.#reconcileModels(
        input.agentType,
        provider.providerId,
        infos,
        { autoEnrollModelIds: ENROLL_NONE }
      );
      for (const a of added) addedAll.push(a.configuredModelId);
      for (const r of removed) removedAll.push(r.configuredModelId);
    }
    return { added: addedAll, removed: removedAll };
  }

  #findAgentProvider(agentType: AgentType, providerType: ProviderType): Provider | undefined {
    const matches = this.#providers
      .listByOrigin("agent")
      .filter(
        (p) =>
          p.origin.kind === "agent" &&
          p.origin.agentType === agentType &&
          p.providerType === providerType
      );
    if (matches.length > 1) {
      throw new Error(
        `[modelManagement] AgentSetupApi: ${matches.length} providers found for ` +
          `(${agentType}, ${providerType}); the (agentType, providerType) ` +
          `idempotency invariant is violated`
      );
    }
    return matches[0];
  }

  #listAgentProviders(agentType: AgentType): readonly Provider[] {
    return this.#providers
      .listByOrigin("agent")
      .filter((p) => p.origin.kind === "agent" && p.origin.agentType === agentType);
  }

  async #resolveModelInfos(
    providerType: ProviderType,
    input: SyncAgentModelsInput,
    providerId?: string
  ): Promise<ModelInfo[]> {
    const wireToInfo = await this.#buildCatalogLookup(providerType);
    return input.wireModelIds.map((id) => {
      const base =
        wireToInfo.get(id) ??
        (providerId ? this.#models.getByWireId(providerId, id)?.info : undefined);
      return {
        ...base,
        id,
        resolvedModelId: input.resolvedModelIds?.[id],
        displayName: input.fallbackDisplayNames?.[id] ?? base?.displayName ?? id,
        description: input.fallbackDescriptions?.[id] ?? base?.description,
      };
    });
  }

  async #buildCatalogLookup(providerType: ProviderType): Promise<ReadonlyMap<string, ModelInfo>> {
    try {
      await this.#catalog.ensureLoaded();
    } catch (err) {
      logWarn(
        "[modelManagement] AgentSetupApi: catalog ensureLoaded failed; falling back to wire-id metadata",
        err
      );
    }
    const lookup = new Map<string, ModelInfo>();
    for (const catalogProvider of this.#catalog.getAllProviders()) {
      if (catalogProvider.providerType !== providerType) continue;
      for (const [wireId, info] of Object.entries(catalogProvider.models)) {
        if (!lookup.has(wireId)) lookup.set(wireId, info);
      }
    }
    return lookup;
  }

  async #reconcileModels(
    agentType: AgentType,
    providerId: string,
    infos: readonly ModelInfo[],
    opts: { autoEnrollModelIds?: readonly string[] }
  ): Promise<{
    added: Array<{ wireId: string; configuredModelId: string }>;
    removed: Array<{ wireId: string; configuredModelId: string }>;
  }> {
    const existing = this.#models.listByProvider(providerId);
    const autoEnrollFilter = opts.autoEnrollModelIds ? new Set(opts.autoEnrollModelIds) : null;

    const matches = new Map<ModelInfo, ConfiguredModel>();
    const unclaimed = new Map(existing.map((model) => [model.info.id, model]));
    const match = (info: ModelInfo, model: ConfiguredModel) => {
      matches.set(info, model);
      unclaimed.delete(model.info.id);
    };

    // Reserve unchanged selectors first because several aliases can resolve to one model.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1125
    const identity = (info: ModelInfo) => info.resolvedModelId ?? info.id;
    for (const info of infos) {
      const current = unclaimed.get(info.id);
      if (current && identity(current.info) === identity(info)) match(info, current);
    }

    const matchUnique = (same: (saved: ModelInfo, incoming: ModelInfo) => boolean) => {
      const remaining = infos.filter((info) => !matches.has(info));
      for (const info of remaining) {
        const candidates = [...unclaimed.values()].filter((m) => same(m.info, info));
        if (candidates.length !== 1) continue;
        const [current] = candidates;
        if (remaining.some((other) => other !== info && same(current.info, other))) continue;
        match(info, current);
      }
    };
    matchUnique((a, b) => identity(a) === identity(b));
    // Older entries have no resolved ID. Only use their name to adopt a newly reported ID.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1125
    matchUnique(
      (a, b) => !a.resolvedModelId && !!b.resolvedModelId && a.displayName === b.displayName
    );

    // Older CLIs can omit the target. An explicit change of target must never inherit its toggle.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1125
    for (const info of infos) {
      if (matches.has(info)) continue;
      const current = unclaimed.get(info.id);
      if (current && (!current.info.resolvedModelId || !info.resolvedModelId)) match(info, current);
    }

    for (const [info, current] of matches) {
      const resolvedModelId = info.resolvedModelId ?? current.info.resolvedModelId;
      if (
        current.info.id !== info.id ||
        current.info.resolvedModelId !== resolvedModelId ||
        current.info.displayName !== info.displayName ||
        current.info.description !== info.description
      ) {
        await this.#models.update(current.configuredModelId, {
          info: {
            id: info.id,
            resolvedModelId,
            displayName: info.displayName,
            description: info.description,
          },
        });
      }
    }

    const removed: Array<{ wireId: string; configuredModelId: string }> = [];
    for (const model of unclaimed.values()) {
      await this.#coordinator.removeConfiguredModel(model.configuredModelId);
      removed.push({ wireId: model.info.id, configuredModelId: model.configuredModelId });
    }

    const added: Array<{ wireId: string; configuredModelId: string }> = [];
    for (const info of infos) {
      if (matches.has(info)) continue;
      const configuredModelId = await this.#models.add({ providerId, info });
      if (!autoEnrollFilter || autoEnrollFilter.has(info.id)) {
        await this.#backends.enableModel(agentType, configuredModelId);
      }
      added.push({ wireId: info.id, configuredModelId });
    }

    return { added, removed };
  }
}
