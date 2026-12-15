import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { Input } from "@/components/ui/input";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingDisclosure } from "@/components/ui/setting-disclosure";
import { SettingSection } from "@/components/ui/setting-section";
import { DEFAULT_OPEN_AREA, SEND_SHORTCUT } from "@/constants";
import { useApp } from "@/context";
import { cn } from "@/lib/utils";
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
import { updateSetting, useSettingsValue, validateCopilotFolder } from "@/settings/model";
import { QuickChatPanel } from "@/settings/v2/components/QuickChatPanel";
import { DesktopOnlySettingsPanel } from "@/settings/v2/components/DesktopOnlySettingsPanel";
import { CopilotFolderChangeNotice } from "@/settings/v2/components/CopilotFolderChangeNotice";
import { LegacyChatPromptsNotice } from "@/settings/v2/components/LegacyChatPromptsNotice";
import { NoteSelectionToolbarSetting } from "@/settings/v2/components/NoteSelectionToolbarSetting";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import { VaultInstructionsSetting } from "@/settings/v2/components/VaultInstructionsSetting";
import { formatDateTime } from "@/utils";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { revealFolderInExplorer } from "@/utils/revealFolderInExplorer";
import { Folder, Loader2 } from "lucide-react";
import { Notice } from "obsidian";
import React, { useEffect, useMemo, useState } from "react";

const LazyAgentSettings = React.lazy(() =>
  import("@/settings/v2/components/AgentSettings").then((module) => ({
    default: module.AgentSettings,
  }))
);

const AgentsSection: React.FC = () => {
  if (!isDesktopRuntime()) {
    // Quick Chat also runs on mobile; its settings must stay outside the desktop import gate.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/373
    return (
      <>
        <DesktopOnlySettingsPanel message="Agent settings are available on desktop." />
        <QuickChatPanel />
      </>
    );
  }
  return (
    <React.Suspense fallback={null}>
      <LazyAgentSettings />
    </React.Suspense>
  );
};

export const BasicSettings: React.FC = () => {
  const app = useApp();
  const settings = useSettingsValue();
  const [isChecking, setIsChecking] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [conversationNoteName, setConversationNoteName] = useState(
    settings.defaultConversationNoteName || "{$date}_{$time}__{$topic}"
  );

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
    setIsChecking(true);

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
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="tw-space-y-4">
      <PlusSettings />

      <AgentsSection />

      <SettingSection label="General">
        <SettingItem
          type="select"
          title="Open plugin in"
          description="Choose where to open the plugin."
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
          description={
            <div className="tw-flex tw-items-center tw-gap-1.5">
              <span className="tw-leading-none">Keyboard shortcut to send messages.</span>
              <HelpTooltip
                content={
                  <div className="tw-flex tw-max-w-96 tw-flex-col tw-gap-2 tw-py-4">
                    <div className="tw-text-xs tw-text-muted">
                      If your selected shortcut doesn&#39;t work, check{" "}
                      <strong>Obsidian → Hotkeys</strong> to see if another command is using the
                      same key combination.
                    </div>
                  </div>
                }
              />
            </div>
          }
          value={settings.defaultSendShortcut}
          onChange={(value) => updateSetting("defaultSendShortcut", value as SEND_SHORTCUT)}
          options={[
            { label: "Enter", value: SEND_SHORTCUT.ENTER },
            { label: "Shift + Enter", value: SEND_SHORTCUT.SHIFT_ENTER },
          ]}
        />

        <SettingItem
          type="switch"
          title="Auto-attach active note"
          description="Attach the note open in the editor to each new chat. With this off, add it from Add context or with @ when you need it."
          checked={settings.autoAttachActiveNote}
          onCheckedChange={(checked) => updateSetting("autoAttachActiveNote", checked)}
        />

        <SettingItem
          type="switch"
          title="Enable tab management"
          description="Show a tab for each chat you open in Copilot Chat, so you can return to it in one click. Closing a tab never stops or deletes its chat."
          checked={settings.enableTabManagement}
          onCheckedChange={(checked) => updateSetting("enableTabManagement", checked)}
        />

        <NoteSelectionToolbarSetting
          checked={settings.noteSelectionToolbar}
          onCheckedChange={(checked) => updateSetting("noteSelectionToolbar", checked)}
        />

        <SettingItem
          type="custom"
          title="Copilot folder location"
          description="Where Copilot keeps chats, commands, memory, and more. Its other folders live inside this one."
        >
          <div className="tw-flex tw-items-center tw-gap-2">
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
              className="tw-w-full sm:tw-w-[160px]"
              label="Copilot folder"
            />
            <Button variant="secondary" onClick={applyFolderChange}>
              Apply
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => revealFolderInExplorer(app, settings.copilotFolder)}
              aria-label="Open Copilot folder"
            >
              <Folder className="tw-size-4" />
            </Button>
          </div>
        </SettingItem>
      </SettingSection>

      <SettingSection label="Custom instructions">
        <LegacyChatPromptsNotice />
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

      <SettingSection label="Saving chats">
        <SettingItem
          type="switch"
          title="Autosave chats as Markdown"
          description="Writes each chat to a Markdown note in your vault after every user message and AI response. With this off, chats still appear in Recent chats; only the Markdown note is skipped."
          checked={settings.autosaveChat}
          onCheckedChange={(checked) => updateSetting("autosaveChat", checked)}
        />

        <Collapsible open={templateOpen} onOpenChange={setTemplateOpen}>
          <CollapsibleTrigger asChild>
            <SettingDisclosure open={templateOpen} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SettingItem
              type="custom"
              title="Chat note name template"
              description={
                <div className="tw-flex tw-items-start tw-gap-1.5 ">
                  <span className="tw-leading-none">Customize the names of saved chat notes.</span>
                  <HelpTooltip
                    content={
                      <div className="tw-flex tw-max-w-96 tw-flex-col tw-gap-2 tw-py-4">
                        <div className="tw-text-sm tw-font-medium tw-text-accent">
                          Note: All the following variables must be included in the template.
                        </div>
                        <div>
                          <div className="tw-text-sm tw-font-medium tw-text-muted">
                            Available variables:
                          </div>
                          <ul className="tw-pl-4 tw-text-sm tw-text-muted">
                            <li>
                              <strong>{"{$date}"}</strong>: Date in YYYYMMDD format
                            </li>
                            <li>
                              <strong>{"{$time}"}</strong>: Time in HHMMSS format
                            </li>
                            <li>
                              <strong>{"{$topic}"}</strong>: Chat topic
                            </li>
                          </ul>
                          <i className="tw-mt-2 tw-text-sm tw-text-muted">
                            Example: {"{$date}_{$time}__{$topic}"} →
                            20250114_153232__polish_this_article_[[Readme]]
                          </i>
                        </div>
                      </div>
                    }
                  />
                </div>
              }
            >
              <div className="tw-flex tw-w-[320px] tw-items-center tw-gap-1.5">
                <Input
                  type="text"
                  className={cn(
                    "tw-min-w-[80px] tw-grow tw-transition-all tw-duration-200",
                    isChecking ? "tw-w-[80px]" : "tw-w-[120px]"
                  )}
                  placeholder="{$date}_{$time}__{$topic}"
                  value={conversationNoteName}
                  onChange={(e) => setConversationNoteName(e.target.value)}
                  disabled={isChecking}
                />

                <Button
                  onClick={() => applyCustomNoteFormat()}
                  disabled={isChecking}
                  variant="secondary"
                >
                  {isChecking ? (
                    <>
                      <Loader2 className="tw-mr-2 tw-size-4 tw-animate-spin" />
                      Apply
                    </>
                  ) : (
                    "Apply"
                  )}
                </Button>
              </div>
            </SettingItem>
          </CollapsibleContent>
        </Collapsible>
      </SettingSection>
    </div>
  );
};
