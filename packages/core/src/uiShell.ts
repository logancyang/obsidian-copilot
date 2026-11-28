export interface UiPlatform {
  readonly isMobile: boolean;
  readonly isMacOS: boolean;
}

export interface UiShell {
  readonly platform: UiPlatform;
  notify(message: string, durationMs?: number): void;
}
