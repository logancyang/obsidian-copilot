import { EnvOverridesSetting } from "@/agentMode/backends/shared/EnvOverridesSetting";
import { updateAgentModeBackendFields, useSettingsValue } from "@/settings/model";
import React from "react";

export const OpencodeSettingsPanel: React.FC = () => {
  const settings = useSettingsValue();
  return (
    <EnvOverridesSetting
      value={settings.agentMode?.backends?.opencode?.envOverrides}
      onChange={(next) => updateAgentModeBackendFields("opencode", { envOverrides: next })}
      nameExample="XDG_CONFIG_HOME"
    />
  );
};
