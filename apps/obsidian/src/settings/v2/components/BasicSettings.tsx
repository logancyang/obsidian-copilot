import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingSection } from "@/components/ui/setting-section";
import { DEFAULT_OPEN_AREA, SEND_SHORTCUT } from "@/constants";
import { useApp } from "@/context";
import { openAgentsFile, writeAgentsFile } from "@/instructions/agentsFile";
import { useAgentsFileDraft } from "@/instructions/useAgentsFileDraft";
import { logError } from "@/logger";
import { debounce } from "@/utils/debounce";
import { ensureCopilotSubfolders } from "@/settings/copilotFolder";
import {
  applyCopilotRootChange,
  copilotRootContainsNotes,
  findCopilotRootFileConflict,
} from "@/settings/copilotRootChange";
import {
  setSettings,
  updateSetting,
  useSettingsValue,
  validateCopilotFolder,
} from "@/settings/model";
import { consumeRequestedCopilotSettingRow } from "@/settings/openSettings";
import { QuickChatPanel } from "@/settings/v2/components/QuickChatPanel";
import { DesktopOnlySettingsPanel } from "@/settings/v2/components/DesktopOnlySettingsPanel";
import { CopilotFolderChangeNotice } from "@/settings/v2/components/CopilotFolderChangeNotice";
import { AgentNotificationSoundSettings } from "@/settings/v2/components/ui/AgentNotificationSoundSettings";
import { NoteSelectionToolbarSetting } from "@/settings/v2/components/NoteSelectionToolbarSetting";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import { VaultInstructionsSetting } from "@/settings/v2/components/VaultInstructionsSetting";
import { formatDateTime } from "@/utils";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { playNotificationSound } from "@/utils/notificationSound";
import {
  NOTIFICATION_SOUND_OPTIONS,
  isNotificationSoundId,
} from "@/utils/notificationSoundCatalog";
import { revealFolderInExplorer } from "@/utils/revealFolderInExplorer";
import { Folder } from "lucide-react";
import { Notice } from "obsidian";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

const LazyAgentSettings = React.lazy(() =>
  import("@/settings/v2/components/AgentSettings").then((module) => ({
    default: module.AgentSettings,
  }))
);

interface AgentsSectionProps {
  revealModelsOf?: string | null;
  onModelsRevealed?: () => void;
}

const AgentsSection: React.FC<AgentsSectionProps> = (props) => {
  if (!isDesktopRuntime()) {
    // Quick Chat also runs on mobile; its settings must stay outside the desktop import gate.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/373
    return (
      <>
        <DesktopOnlySettingsPanel message="Agent settings are available on desktop." />
        <SettingSection label="Quick Chat">
          <QuickChatPanel />
        </SettingSection>
      </>
    );
  }
  return <LazyAgentSettings {...props} />;
};

const AfterAgentsLoad: React.FC<{ run: () => void }> = ({ run }) => {
  useEffect(run, [run]);
  return null;
};

interface BasicSettingsProps extends AgentsSectionProps {
  onSeePlusFeatures?: () => void;
}

export const BasicSettings: React.FC<BasicSettingsProps> = ({
  onSeePlusFeatures,
  revealModelsOf,
  onModelsRevealed,
}) => {
  const app = useApp();
  const settings = useSettingsValue();
  const [conversationNoteName, setConversationNoteName] = useState(
    settings.defaultConversationNoteName || "{$date}_{$time}__{$topic}"
  );

  const tabManagementRow = useRef<HTMLDivElement>(null);
  const revealRequestedRow = useCallback(() => {
    if (consumeRequestedCopilotSettingRow() === "enableTabManagement") {
      tabManagementRow.current?.scrollIntoView({ block: "center" });
    }
  }, []);

  const persistedRoot = settings.copilotFolder;
  const [folderDraft, setFolderDraft] = useState(persistedRoot);

  useEffect(() => {
    /* eslint-disable @eslint-react/hooks-extra/no-direct-set-state-in-use-effect -- resync the draft when the persisted root changes underneath us (e.g. Reset Settings or a completed change) */
    setFolderDraft(persistedRoot);
    /* eslint-enable @eslint-react/hooks-extra/no-direct-set-state-in-use-effect -- resume checking after persisted-root synchronization */
  }, [persistedRoot]);

  const [vaultInstructions, setVaultInstructions] = useAgentsFileDraft(app, "");

  const saveVaultInstructions = useMemo(() => {
    let queue: Promise<void> = Promise.resolve();
    const enqueue = (next: string): Promise<void> => {
      queue = queue.then(() =>
        writeAgentsFile(app, "", next).catch((error) => {
          logError("Failed to save vault instructions.", error);
          new Notice("Failed to save AGENTS.md.");
        })
      );
      return queue;
    };
    return debounce(enqueue, 1000);
  }, [app]);
  useEffect(() => () => void saveVaultInstructions.flush(), [saveVaultInstructions]);

  const handleOpenVaultInstructions = async () => {
    await saveVaultInstructions.flush();
    (app as unknown as { setting: { close: () => void } }).setting.close();
    try {
      await openAgentsFile(app, "");
    } catch (error) {
      logError("Failed to open vault AGENTS.md.", error);
      new Notice(error instanceof Error ? error.message : "Failed to open AGENTS.md.");
    }
  };

  const applyFolderChange = () => {
    const validation = validateCopilotFolder(folderDraft, app.vault.configDir);
    if (!validation.ok) {
      new Notice(`Invalid Copilot folder: ${validation.reason}`, 5000);
      return;
    }
    const folder = validation.folder;
    if (folder === persistedRoot) {
      new Notice("That's already the Copilot folder.", 3000);
      return;
    }
    const conflict = findCopilotRootFileConflict(app, folder);
    if (conflict) {
      new Notice(
        `"${conflict}" is an existing file, so "${folder}" can't be used as a folder. Choose another location.`,
        8000
      );
      return;
    }
    const containsMarkdown = copilotRootContainsNotes(app, folder);
    new ConfirmModal(
      app,
      () => {
        void applyCopilotRootChange(app, folder)
          .then(() => ensureCopilotSubfolders(app.vault, { copilotFolder: folder }))
          .then(() => new Notice(`Copilot folder changed to "${folder}".`, 4000))
          .catch(
            () => new Notice("Failed to change the Copilot folder. Check the Copilot log.", 5000)
          );
      },
      <CopilotFolderChangeNotice
        oldRoot={persistedRoot}
        newRoot={folder}
        containsMarkdown={containsMarkdown}
      />,
      "",
      containsMarkdown ? "Use folder" : "Change folder",
      "Cancel",
      () => setFolderDraft(persistedRoot)
    ).open();
  };

  const applyCustomNoteFormat = () => {
    try {
      const format = conversationNoteName || "{$date}_{$time}__{$topic}";
      const requiredVars = ["{$date}", "{$time}", "{$topic}"];
      const missingVars = requiredVars.filter((v) => !format.includes(v));

      if (missingVars.length > 0) {
        new Notice(`Error: Missing required variables: ${missingVars.join(", ")}`, 4000);
        return;
      }

      const illegalChars = /[\\/:*?"<>|]/;
      const formatWithoutVars = format
        .replace(/\{\$date}/g, "")
        .replace(/\{\$time}/g, "")
        .replace(/\{\$topic}/g, "");

      if (illegalChars.test(formatWithoutVars)) {
        new Notice(`Error: Format contains illegal characters (\\/:*?"<>|)`, 4000);
        return;
      }

      const { fileName: timestampFileName } = formatDateTime(new Date());
      const firstTenWords = "test topic name";

      const customFileName = format
        .replace("{$topic}", firstTenWords.slice(0, 100).replace(/\s+/g, "_"))
        .replace("{$date}", timestampFileName.split("_")[0])
        .replace("{$time}", timestampFileName.split("_")[1]);

      updateSetting("defaultConversationNoteName", format);
      setConversationNoteName(format);
      new Notice(`Format applied successfully! Example: ${customFileName}`, 4000);
    } catch (error) {
      new Notice(
        `Error applying format: ${error instanceof Error ? error.message : String(error)}`,
        4000
      );
    }
  };

  return (
    <div className="tw-space-y-5">
      <PlusSettings onSeeFeatures={onSeePlusFeatures} />

      <React.Suspense fallback={null}>
        <AgentsSection revealModelsOf={revealModelsOf} onModelsRevealed={onModelsRevealed} />
        {/* The agents load late and push every row below them down, so a requested row is scrolled to only once they show.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1200 */}
        <AfterAgentsLoad run={revealRequestedRow} />
      </React.Suspense>

      <SettingSection label="General">
        <div ref={tabManagementRow}>
          <SettingItem
            type="switch"
            title="Enable tab management"
            description="Show a tab for each open chat."
            checked={settings.enableTabManagement}
            onCheckedChange={(checked) => updateSetting("enableTabManagement", checked)}
          />
        </div>

        <SettingItem
          type="switch"
          title="Auto-attach active note"
          description="Attach the note open in the editor to each new chat."
          checked={settings.autoAttachActiveNote}
          onCheckedChange={(checked) => updateSetting("autoAttachActiveNote", checked)}
        />

        <NoteSelectionToolbarSetting
          checked={settings.noteSelectionToolbar}
          onCheckedChange={(checked) => updateSetting("noteSelectionToolbar", checked)}
        />

        <SettingItem
          type="switch"
          title="Autosave chats as Markdown"
          checked={settings.autosaveChat}
          onCheckedChange={(checked) => updateSetting("autosaveChat", checked)}
        />

        {isDesktopRuntime() && (
          <AgentNotificationSoundSettings
            enabled={settings.agentMode.notificationSound}
            onEnabledChange={(enabled) =>
              setSettings((cur) => ({
                agentMode: { ...cur.agentMode, notificationSound: enabled },
              }))
            }
            onSoundChange={(value) => {
              if (!isNotificationSoundId(value)) return;
              setSettings((cur) => ({
                agentMode: { ...cur.agentMode, notificationSoundId: value },
              }));
              playNotificationSound(value);
            }}
            soundId={settings.agentMode.notificationSoundId}
            soundOptions={NOTIFICATION_SOUND_OPTIONS}
          />
        )}

        <SettingItem
          type="select"
          title="Open plugin in"
          value={settings.defaultOpenArea}
          onChange={(value) => updateSetting("defaultOpenArea", value as DEFAULT_OPEN_AREA)}
          options={[
            { label: "Sidebar view", value: DEFAULT_OPEN_AREA.VIEW },
            { label: "Editor", value: DEFAULT_OPEN_AREA.EDITOR },
          ]}
        />

        <SettingItem
          type="select"
          title="Send shortcut"
          value={settings.defaultSendShortcut}
          onChange={(value) => updateSetting("defaultSendShortcut", value as SEND_SHORTCUT)}
          options={[
            { label: "Enter", value: SEND_SHORTCUT.ENTER },
            { label: "Shift + Enter", value: SEND_SHORTCUT.SHIFT_ENTER },
          ]}
        />

        <SettingItem
          type="custom"
          fillWhenNarrow
          title="Chat note name template"
          description="Must include the date, time and topic."
        >
          <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
            <Input
              type="text"
              className="tw-w-full tw-min-w-0 @lg/settings:tw-w-[210px]"
              placeholder="{$date}_{$time}__{$topic}"
              label="Chat note name template"
              value={conversationNoteName}
              onChange={(e) => setConversationNoteName(e.target.value)}
            />
            <Button variant="secondary" className="tw-px-3" onClick={applyCustomNoteFormat}>
              Apply
            </Button>
          </div>
        </SettingItem>

        <SettingItem
          type="custom"
          fillWhenNarrow
          title="Copilot folder location"
          description="Where Copilot keeps chats, commands, memory, and more."
        >
          <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
            <Input
              type="text"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyFolderChange();
                }
              }}
              placeholder="copilot"
              className="tw-w-full tw-min-w-0 @lg/settings:tw-w-[130px]"
              label="Copilot folder"
            />
            <Button variant="secondary" className="tw-px-3" onClick={applyFolderChange}>
              Apply
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => revealFolderInExplorer(app, settings.copilotFolder)}
              aria-label="Open Copilot folder"
            >
              <Folder className="tw-size-3.5" />
            </Button>
          </div>
        </SettingItem>

        {vaultInstructions !== null && (
          <VaultInstructionsSetting
            value={vaultInstructions}
            onChange={(next) => {
              setVaultInstructions(next);
              void saveVaultInstructions(next);
            }}
            onOpen={() => void handleOpenVaultInstructions()}
          />
        )}
      </SettingSection>
    </div>
  );
};
