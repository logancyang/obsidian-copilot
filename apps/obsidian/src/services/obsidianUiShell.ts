import { logError } from "@/logger";
import { insertAtCursor } from "@/utils";
import { openFileInTab, openVaultPath } from "@/utils/openVaultPath";
import type { UiShell } from "@copilot/core/uiShell";
import { Keymap, Notice, Platform, TFile, type App } from "obsidian";

export function createObsidianUiShell(app: App): UiShell {
  return {
    platform: {
      get isMobile() {
        return Platform.isMobile;
      },
      get isMacOS() {
        return Platform.isMacOS;
      },
    },
    notify(message, durationMs) {
      new Notice(message, durationMs);
    },
    openNote(path, { pane = false } = {}) {
      const file = app.vault.getAbstractFileByPath(path);
      // Opening a path whose file was renamed or deleted after the turn would create an empty note.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/348
      if (!(file instanceof TFile)) {
        new Notice(`${path} no longer exists.`);
        return;
      }
      void openFileInTab(app, file, pane).catch((error: unknown) =>
        logError("[UiShell] failed to open the note", error)
      );
    },
    openPath(path, { pane } = {}) {
      openVaultPath(app, path, { pane });
    },
    insertAtCursor(text) {
      void insertAtCursor(app, text);
    },
    paneForClick(click) {
      return Keymap.isModEvent(new MouseEvent("click", click));
    },
  };
}
