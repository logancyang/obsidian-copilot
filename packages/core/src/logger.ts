export type LogLevel = "info" | "warn" | "error" | "fatal";

export interface LogSink {
  write(level: LogLevel, args: unknown[]): void;
  writeMarkdownBlock(lines: string[]): void;
}

// Each shell installs its sink first thing at startup, so where none is installed (unit tests, the gallery) entries drop instead of reaching the console. https://github.com/Brevilabs/obsidian-copilot-private/issues/994
let installedSink: LogSink | null = null;

export function setLogSink(sink: LogSink | null): void {
  installedSink = sink;
}

export function logInfo(...args: unknown[]): void {
  installedSink?.write("info", args);
}

export function logWarn(...args: unknown[]): void {
  installedSink?.write("warn", args);
}

export function logError(...args: unknown[]): void {
  installedSink?.write("error", args);
}

export function logFatalError(...args: unknown[]): void {
  installedSink?.write("fatal", args);
}

export function logMarkdownBlock(lines: string[]): void {
  installedSink?.writeMarkdownBlock(lines);
}
