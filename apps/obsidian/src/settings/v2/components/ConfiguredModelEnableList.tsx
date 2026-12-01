import {
  mapProviderToOpencodeId,
  ModelEnableList,
  type BackendDescriptor,
  type ModelEnableGroup,
} from "@/agentMode";
import { logError } from "@/logger";
import {
  backendsAtom,
  configuredModelsAtom,
  copilotPlusCatalogAtom,
  copilotPlusLockedAtom,
  providersAtom,
  useModelManagement,
  type AgentType,
} from "@/modelManagement";
import { settingsStore } from "@/settings/model";
import { useAtomValue } from "jotai";
import React from "react";
import { buildModelEnableGroups, partitionCandidates } from "./configuredModelGrouping";

interface ConfiguredModelEnableListProps {
  descriptor: BackendDescriptor;
}

const EMPTY_ENABLED: readonly string[] = Object.freeze([]);

const isOpencodeRoutableProvider = (
  provider: Parameters<typeof mapProviderToOpencodeId>[0]
): boolean => mapProviderToOpencodeId(provider) !== null;

export const ConfiguredModelEnableList: React.FC<ConfiguredModelEnableListProps> = ({
  descriptor,
}) => {
  const api = useModelManagement();
  const agentType = descriptor.id as AgentType;

  const configuredModels = useAtomValue(configuredModelsAtom, { store: settingsStore });
  const providers = useAtomValue(providersAtom, { store: settingsStore });
  const backends = useAtomValue(backendsAtom, { store: settingsStore });

  const [query, setQuery] = React.useState("");

  const enabledIds = React.useMemo(() => {
    const list = backends[agentType]?.enabledModels ?? EMPTY_ENABLED;
    return new Set(list);
  }, [backends, agentType]);

  const isOpencode = descriptor.id === "opencode";

  const partition = React.useMemo(
    () =>
      partitionCandidates(
        configuredModels,
        providers,
        enabledIds,
        agentType,
        isOpencode,
        isOpencodeRoutableProvider
      ),
    [configuredModels, providers, enabledIds, agentType, isOpencode]
  );

  const copilotProviderMissing = !Object.values(providers).some(
    (provider) => provider.origin.kind === "copilot-plus"
  );
  const copilotLocked = useAtomValue(copilotPlusLockedAtom, { store: settingsStore });
  const copilotPlusCatalog = useAtomValue(copilotPlusCatalogAtom, { store: settingsStore });

  const groups = React.useMemo<ModelEnableGroup[]>(
    () =>
      buildModelEnableGroups(
        partition,
        isOpencode,
        query,
        copilotProviderMissing,
        copilotPlusCatalog,
        copilotLocked
      ),
    [partition, isOpencode, query, copilotProviderMissing, copilotLocked, copilotPlusCatalog]
  );

  const handleToggle = React.useCallback(
    (id: string, enabled: boolean) => {
      api.backendConfigRegistry
        .setModelEnabled(agentType, id, enabled)
        .catch((err) => logError(`[AgentMode] toggle model ${id} for ${agentType} failed`, err));
    },
    [api, agentType]
  );

  const emptyState =
    descriptor.id === "opencode" ? (
      <span>
        No models yet. Add a provider on the <span className="tw-font-medium">BYOK</span> tab, or
        sign in to an OpenCode subscription, to choose models here.
      </span>
    ) : (
      <span>
        No models yet. Install and sign in to {descriptor.displayName}, or start a chat with it, to
        see its models.
      </span>
    );

  return (
    <ModelEnableList
      groups={groups}
      onToggle={handleToggle}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder={`Search ${descriptor.displayName} models…`}
      emptyState={emptyState}
      defaultOpenGroupKey={groups[0]?.key}
    />
  );
};
