import type { ChatModeState } from "@copilot/protocol/session";
import type { AgentModePickerOverride } from "./useAgentModePicker";
import { notifyPickerRefusal, type PickerCommand } from "./agentModelPickerHelpers";

export function buildAgentModePicker(args: {
  mode: ChatModeState | null;
  canSwitchMode: boolean | null;
  command: PickerCommand;
}): AgentModePickerOverride | null {
  const { mode, canSwitchMode, command } = args;
  if (!mode) return null;
  return {
    options: mode.options,
    value: mode.current,
    disabled: canSwitchMode === false,
    onChange: (value) => {
      void command({ name: "selectMode", mode: value }).then((result) =>
        notifyPickerRefusal(result, "mode")
      );
    },
  };
}
