import type { UiShell } from "@copilot/core/uiShell";
import { Notice, Platform } from "obsidian";

export const obsidianUiShell: UiShell = {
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
