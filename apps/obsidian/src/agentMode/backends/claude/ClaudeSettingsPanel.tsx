import { EnvOverridesSetting } from "@/agentMode/backends/shared/EnvOverridesSetting";
import { ClaudeAutoMemorySetting } from "@/agentMode/backends/claude/ui/ClaudeAutoMemorySetting";
import { ClaudeAutoModePermissionSetting } from "@/agentMode/backends/claude/ui/ClaudeAutoModePermissionSetting";
import { SettingItem } from "@/components/ui/setting-item";
import type { App } from "obsidian";
import { useSettingsValue } from "@/settings/model";
import { openWithSystemDefault } from "@/utils/openWithSystemDefault";
import { getVaultBase } from "@/utils/vaultPath";
import React from "react";
import {
  findClaudeAutoMemoryFolder,
  resolveClaudeAutoModePermission,
  updateClaudeFields,
} from "./descriptor";

interface Props {
  app: App;
}

export const ClaudeSettingsPanel: React.FC<Props> = ({ app }) => {
  const settings = useSettingsValue();
  const vaultBase = getVaultBase(app);
  const autoMemory = settings.agentMode?.backends?.claude?.autoMemory;
  const envOverridesKey = JSON.stringify(settings.agentMode?.backends?.claude?.envOverrides ?? {});
  const [memoryFolder, setMemoryFolder] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (!vaultBase) return;
    let current = true;
    void findClaudeAutoMemoryFolder(vaultBase).then((folder) => {
      if (current) setMemoryFolder(folder);
    });
    return () => {
      current = false;
    };
  }, [vaultBase, autoMemory, envOverridesKey]);

  return (
    <>
      <ClaudeAutoModePermissionSetting
        value={resolveClaudeAutoModePermission(settings)}
        onChange={(autoModePermission) => updateClaudeFields({ autoModePermission })}
      />

      <SettingItem
        type="switch"
        title="Show extended thinking"
        description="Uses more tokens."
        checked={Boolean(settings.agentMode?.backends?.claude?.enableThinking)}
        onCheckedChange={(checked) => updateClaudeFields({ enableThinking: checked })}
      />

      <SettingItem
        type="switch"
        title="Claude in Chrome"
        description={
          <>
            Requires the{" "}
            <a
              href="https://claude.com/chrome"
              target="_blank"
              rel="noopener noreferrer"
              className="tw-text-accent tw-no-underline hover:tw-underline"
            >
              Claude in Chrome extension
            </a>
            .
          </>
        }
        checked={Boolean(settings.agentMode?.backends?.claude?.enableChrome)}
        onCheckedChange={(checked) => updateClaudeFields({ enableChrome: checked })}
      />

      <ClaudeAutoMemorySetting
        value={autoMemory}
        onChange={(next) => updateClaudeFields({ autoMemory: next })}
        memoryFolder={memoryFolder}
        onOpen={(folder) => void openWithSystemDefault(folder)}
      />

      <EnvOverridesSetting
        value={settings.agentMode?.backends?.claude?.envOverrides}
        onChange={(next) => updateClaudeFields({ envOverrides: next })}
        nameExample="CLAUDE_CONFIG_DIR"
      />
    </>
  );
};
