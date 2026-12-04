import type { CopilotSettings } from "@/settings/model";

const mockGetSettings = jest.fn<CopilotSettings, []>();

jest.mock("@/settings/model", () => ({
  getSettings: () => mockGetSettings(),
}));

const mockAppend = jest.fn<Promise<void>, [string, ...unknown[]]>();
const mockAppendMarkdownBlock = jest.fn<Promise<void>, [string[]]>();

jest.mock("@/logFileManager", () => ({
  logFileManager: {
    append: (level: string, ...args: unknown[]) => mockAppend(level, ...args),
    appendMarkdownBlock: (lines: string[]) => mockAppendMarkdownBlock(lines),
  },
}));

import { pluginLogSink } from "@/logSink";

describe("logSink", () => {
  let logSpy: jest.SpyInstance;
  let debugSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  function setDebug(debug: boolean): void {
    mockGetSettings.mockReturnValue({ debug } as CopilotSettings);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockAppend.mockResolvedValue(undefined);
    mockAppendMarkdownBlock.mockResolvedValue(undefined);
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    debugSpy = jest.spyOn(console, "debug").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("pluginLogSink", () => {
    describe("write()", () => {
      it("prints info entries with console.debug rather than console.log when debug is enabled", () => {
        setDebug(true);

        pluginLogSink.write("info", ["retrieved chunks", 3]);

        expect(debugSpy).toHaveBeenCalledWith("retrieved chunks", 3);
        expect(logSpy).not.toHaveBeenCalled();
      });

      it("prints warn entries with console.warn and error entries with console.error when debug is enabled", () => {
        const failure = new Error("boom");
        setDebug(true);

        pluginLogSink.write("warn", ["rate limited"]);
        pluginLogSink.write("error", ["Request failed.", failure]);

        expect(warnSpy).toHaveBeenCalledWith("rate limited");
        expect(errorSpy).toHaveBeenCalledWith("Request failed.", failure);
      });

      it("leaves the console untouched for info, warn and error entries when debug is disabled", () => {
        setDebug(false);

        pluginLogSink.write("info", ["retrieved chunks"]);
        pluginLogSink.write("warn", ["rate limited"]);
        pluginLogSink.write("error", [new Error("boom")]);

        expect(debugSpy).not.toHaveBeenCalled();
        expect(warnSpy).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
      });

      it("prints fatal entries with console.error even when debug is disabled", () => {
        const failure = new Error("settings unreadable");
        setDebug(false);

        pluginLogSink.write("fatal", ["Copilot failed to start.", failure]);

        expect(errorSpy).toHaveBeenCalledWith("Copilot failed to start.", failure);
      });

      it("appends every entry to the rolling log file under its level, whether or not debug is enabled", () => {
        const failure = new Error("boom");
        setDebug(false);
        pluginLogSink.write("info", ["first"]);
        pluginLogSink.write("warn", ["second"]);
        setDebug(true);
        pluginLogSink.write("error", ["third", failure]);
        pluginLogSink.write("fatal", ["fourth"]);

        expect(mockAppend.mock.calls).toEqual([
          ["INFO", "first"],
          ["WARN", "second"],
          ["ERROR", "third", failure],
          ["ERROR", "fourth"],
        ]);
      });
    });

    describe("writeMarkdownBlock()", () => {
      it("appends the block to the rolling log file without writing to the console", () => {
        setDebug(true);
        const lines = ["", "| PATH | SCORE |", "| --- | ---: |", ""];

        pluginLogSink.writeMarkdownBlock(lines);

        expect(mockAppendMarkdownBlock).toHaveBeenCalledWith(lines);
        expect(debugSpy).not.toHaveBeenCalled();
        expect(mockAppend).not.toHaveBeenCalled();
      });
    });
  });
});
