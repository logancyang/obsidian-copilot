import type { UiShell } from "@copilot/core/uiShell";
import { Notice, Platform } from "obsidian";

export const obsidianUiShell: UiShell = {
  // app.emulateMobile(true) switches Platform while the plugin stays loaded, so each fact is read when asked: https://github.com/Brevilabs/obsidian-copilot-private/issues/994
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
};
