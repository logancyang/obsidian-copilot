import type { LogLevel, LogSink } from "@copilot/core/logger";
import { logFileManager } from "@/logFileManager";
import { getSettings } from "@/settings/model";

const LOG_FILE_LEVELS = {
  info: "INFO",
  warn: "WARN",
  error: "ERROR",
  fatal: "ERROR",
} as const satisfies Record<LogLevel, string>;

function printToConsole(level: LogLevel, args: unknown[]): void {
  switch (level) {
    case "info":
      // eslint-disable-next-line no-restricted-syntax -- the plugin log sink is the approved console boundary.
      console.debug(...args);
      return;
    case "warn":
      // eslint-disable-next-line no-restricted-syntax -- the plugin log sink is the approved console.warn boundary.
      console.warn(...args);
      return;
    case "error":
    case "fatal":
      // eslint-disable-next-line no-restricted-syntax -- the plugin log sink is the approved console.error boundary.
      console.error(...args);
  }
}

export const pluginLogSink: LogSink = {
  write(level, args) {
    if (level === "fatal" || getSettings().debug) {
      printToConsole(level, args);
    }
    void logFileManager.append(LOG_FILE_LEVELS[level], ...args);
  },
  writeMarkdownBlock(lines) {
    void logFileManager.appendMarkdownBlock(lines);
  },
};
