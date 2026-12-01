import { ModelEnableList, type ModelEnableGroup } from "@/components/ui/ModelEnableList";
import { logError } from "@/logger";
import {
  backendsAtom,
  configuredModelsAtom,
  copilotPlusLockedAtom,
  providersAtom,
  useModelManagement,
} from "@/modelManagement";
import { settingsStore } from "@/settings/model";
import { useAtomValue } from "jotai";
import React from "react";
import { buildModelEnableGroups, partitionChatCandidates } from "./configuredModelGrouping";

const EMPTY_ENABLED: readonly string[] = Object.freeze([]);

export const ChatModelEnableList: React.FC = () => {
  const api = useModelManagement();

  const configuredModels = useAtomValue(configuredModelsAtom, { store: settingsStore });
  const providers = useAtomValue(providersAtom, { store: settingsStore });
  const backends = useAtomValue(backendsAtom, { store: settingsStore });

  const [query, setQuery] = React.useState("");

  const enabledIds = React.useMemo(
    () => new Set(backends.chat?.enabledModels ?? EMPTY_ENABLED),
    [backends]
  );

  const partition = React.useMemo(
    () => partitionChatCandidates(configuredModels, providers, enabledIds),
    [configuredModels, providers, enabledIds]
  );

  const copilotLocked = useAtomValue(copilotPlusLockedAtom, { store: settingsStore });
  const groups = React.useMemo<ModelEnableGroup[]>(
    () => buildModelEnableGroups(partition, false, query, false, undefined, copilotLocked),
    [partition, query, copilotLocked]
  );

  const handleToggle = React.useCallback(
    (id: string, enabled: boolean) => {
      api.backendConfigRegistry
        .setModelEnabled("chat", id, enabled)
        .catch((err) => logError(`[QuickChat] toggle model ${id} failed`, err));
    },
    [api]
  );

  const emptyState = (
    <span>
      No models yet. Add a provider on the <span className="tw-font-medium">BYOK</span> tab to use
      it in Quick Chat.
    </span>
  );

  return (
    <ModelEnableList
      groups={groups}
      onToggle={handleToggle}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Search chat models…"
      emptyState={emptyState}
    />
  );
};
