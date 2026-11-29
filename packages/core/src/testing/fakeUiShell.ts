import type { OpenOptions, UiPlatform, UiShell } from "@copilot/core/uiShell";

export interface ShownNotice {
  message: string;
  durationMs?: number;
}

export interface OpenedPath {
  path: string;
  options?: OpenOptions;
}

export interface FakeUiShell extends UiShell {
  readonly notices: ShownNotice[];
  readonly openedNotes: OpenedPath[];
  readonly openedPaths: OpenedPath[];
  readonly insertedTexts: string[];
}

export function createFakeUiShell(platform: Partial<UiPlatform> = {}): FakeUiShell {
  const notices: ShownNotice[] = [];
  const openedNotes: OpenedPath[] = [];
  const openedPaths: OpenedPath[] = [];
  const insertedTexts: string[] = [];
  return {
    platform: { isMobile: false, isMacOS: false, ...platform },
    notices,
    openedNotes,
    openedPaths,
    insertedTexts,
    notify(message, durationMs) {
      notices.push({ message, durationMs });
    },
    openNote(path, options) {
      openedNotes.push({ path, options });
    },
    openPath(path, options) {
      openedPaths.push({ path, options });
    },
    insertAtCursor(text) {
      insertedTexts.push(text);
    },
    paneForClick({ button, metaKey, ctrlKey }) {
      return button === 1 || metaKey || ctrlKey ? "tab" : false;
    },
  };
}
