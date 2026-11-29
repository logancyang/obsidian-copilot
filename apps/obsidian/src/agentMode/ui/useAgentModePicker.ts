import { useMemo } from "react";
import type { CopilotMode } from "@/agentMode/session/types";
import { useChatCommand, useLiveChatState } from "@/agentMode/ui/hooks/useSessionSlice";
import type { LiveChatId } from "@copilot/protocol/session";
import { buildAgentModePicker } from "./agentModePickerHelpers";

export interface AgentModePickerOverride {
  options: { label: string; value: CopilotMode }[];
  value: CopilotMode | null;
  onChange: (value: CopilotMode) => void;
  disabled?: boolean;
}

export function useAgentModePicker(liveChatId: LiveChatId): AgentModePickerOverride | null {
  const { mode, canSwitchMode } = useLiveChatState(liveChatId);
  const command = useChatCommand(liveChatId);
  return useMemo(
    () => buildAgentModePicker({ mode, canSwitchMode, command }),
    [mode, canSwitchMode, command]
  );
}
