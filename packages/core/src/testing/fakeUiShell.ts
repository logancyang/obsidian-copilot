import type { UiPlatform, UiShell } from "@copilot/core/uiShell";

export interface ShownNotice {
  message: string;
  durationMs?: number;
}

export interface FakeUiShell extends UiShell {
  readonly notices: ShownNotice[];
}

export function createFakeUiShell(platform: Partial<UiPlatform> = {}): FakeUiShell {
  const notices: ShownNotice[] = [];
  return {
    platform: { isMobile: false, isMacOS: false, ...platform },
    notices,
    notify(message, durationMs) {
      notices.push({ message, durationMs });
    },
  };
}
