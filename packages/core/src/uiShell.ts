export interface UiPlatform {
  readonly isMobile: boolean;
  readonly isMacOS: boolean;
}

export type OpenPane = boolean | "tab" | "split" | "window";

export interface OpenOptions {
  readonly pane?: OpenPane;
}

export interface LinkClick {
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

export interface UiShell {
  readonly platform: UiPlatform;
  notify(message: string, durationMs?: number): void;
  openNote(path: string, options?: OpenOptions): void;
  openPath(path: string, options?: OpenOptions): void;
  insertAtCursor(text: string): void;
  paneForClick(click: LinkClick): OpenPane;
}
