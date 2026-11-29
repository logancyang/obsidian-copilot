import { resolveEffort } from "@/lib/model-effort";
import { SettingItem } from "@/components/ui/setting-item";
import React from "react";
import type { BackendId, EnabledModelEntry, ModelSelection } from "@/agentMode/session/types";
import { AgentDefaultEffortSetting } from "@/agentMode/ui/AgentDefaultEffortSetting";
import { useHostCommand, useHostSlice } from "@/agentMode/ui/hooks/useSessionSlice";
import {
  EMPTY_EFFORT_OPTIONS,
  MISSING_KEY_LABEL,
  resolveEffortOptions,
} from "./agentModelPickerHelpers";

interface Props {
  backendId: BackendId;
}

const AGENT_DEFAULT_VALUE = "__agent_default__";
const AGENT_DEFAULT_LABEL = "Agent default";
const EFFORT_NOT_SUPPORTED_LABEL = "Not supported";

export const AgentDefaultModelSetting: React.FC<Props> = ({ backendId }) => {
  const agent = useHostSlice("pickerCatalog").agents.find(({ id }) => id === backendId);
  const runHostCommand = useHostCommand();
  const enabled = agent?.enabledModels ?? null;

  const current = agent?.defaultSelection ?? null;
  const hasExplicitDefault = current !== null;

  if ((!enabled || enabled.length === 0) && !hasExplicitDefault) return null;

  const save = (selection: ModelSelection | null): void => {
    void runHostCommand({ name: "setDefaultModel", backendId, selection });
  };

  const selectedBaseId = current?.baseModelId ?? AGENT_DEFAULT_VALUE;
  const effortOptions = hasExplicitDefault
    ? resolveEffortOptions(agent, selectedBaseId)
    : EMPTY_EFFORT_OPTIONS;
  const onModelChange = (baseModelId: string): void => {
    if (baseModelId === AGENT_DEFAULT_VALUE) {
      save(null);
      return;
    }
    save({
      baseModelId,
      effort: resolveEffort(current?.effort, resolveEffortOptions(agent, baseModelId)),
    });
  };

  const onEffortChange = (effort: string | null): void => {
    if (!hasExplicitDefault) return;
    save({ baseModelId: selectedBaseId, effort });
  };

  const enabledOptions = (enabled ?? []).map((e) => ({
    label: modelOptionLabel(e),
    value: e.baseModelId,
  }));
  const defaultMissingFromEnabled =
    hasExplicitDefault && !enabledOptions.some((o) => o.value === selectedBaseId);
  const modelOptions = defaultMissingFromEnabled
    ? [
        { label: AGENT_DEFAULT_LABEL, value: AGENT_DEFAULT_VALUE },
        { label: `${current?.baseModelId} (disabled)`, value: selectedBaseId },
        ...enabledOptions,
      ]
    : [{ label: AGENT_DEFAULT_LABEL, value: AGENT_DEFAULT_VALUE }, ...enabledOptions];

  return (
    <>
      <SettingItem
        type="select"
        title="Default model"
        description="Used for new chats on this agent. Open chats switch on their next turn."
        value={selectedBaseId}
        onChange={onModelChange}
        options={modelOptions}
      />
      <AgentDefaultEffortSetting
        value={current?.effort ?? null}
        options={effortOptions}
        disabledLabel={hasExplicitDefault ? EFFORT_NOT_SUPPORTED_LABEL : AGENT_DEFAULT_LABEL}
        onChange={onEffortChange}
      />
    </>
  );
};

function modelOptionLabel(entry: EnabledModelEntry): string {
  const base = entry.name || entry.baseModelId;
  return entry.credentialState === "missing_key" ? `${base} (${MISSING_KEY_LABEL})` : base;
}
