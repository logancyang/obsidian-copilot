import { useMemo } from "react";
import type { ModelSelectorEntry } from "@/components/ui/ModelSelector";
import {
  useChatCommand,
  useHostCommand,
  useHostSlice,
  useLiveChatState,
} from "@/agentMode/ui/hooks/useSessionSlice";
import type { LiveChatId } from "@copilot/protocol/session";
import { buildAgentModelPicker } from "./agentModelPickerHelpers";

export interface AgentModelPickerOverride {
  models: ModelSelectorEntry[];
  value: string;
  onChange: (modelKey: string) => void;
  disabled?: boolean;
  effort?: {
    options: { label: string; value: string | null }[];
    value: string | null;
    onChange: (value: string | null) => void;
    disabled?: boolean;
  };
  effortOptionsByModelKey?: Record<string, { label: string; value: string | null }[]>;
  commitSelection?: (modelKey: string, effort: string | null) => void;
}

export function useAgentModelPicker(liveChatId: LiveChatId): AgentModelPickerOverride {
  const catalog = useHostSlice("pickerCatalog");
  const { backendId, model, isStarting, canSwitchModel, canSwitchEffort, canSwitchAgent } =
    useLiveChatState(liveChatId);
  const command = useChatCommand(liveChatId);
  const hostCommand = useHostCommand();
  return useMemo(
    () =>
      buildAgentModelPicker({
        command,
        hostCommand,
        catalog,
        chat: { backendId, model, isStarting, canSwitchModel, canSwitchEffort, canSwitchAgent },
      }),
    [
      command,
      hostCommand,
      catalog,
      backendId,
      model,
      isStarting,
      canSwitchModel,
      canSwitchEffort,
      canSwitchAgent,
    ]
  );
}
