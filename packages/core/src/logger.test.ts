import {
  logError,
  logFatalError,
  logInfo,
  logMarkdownBlock,
  logWarn,
  setLogSink,
  type LogSink,
} from "@copilot/core/logger";

interface FakeLogSink extends LogSink {
  write: jest.Mock<void, Parameters<LogSink["write"]>>;
  writeMarkdownBlock: jest.Mock<void, Parameters<LogSink["writeMarkdownBlock"]>>;
}

function fakeLogSink(): FakeLogSink {
  return {
    write: jest.fn<void, Parameters<LogSink["write"]>>(),
    writeMarkdownBlock: jest.fn<void, Parameters<LogSink["writeMarkdownBlock"]>>(),
  };
}

describe("logger", () => {
  let sink: FakeLogSink;

  beforeEach(() => {
    sink = fakeLogSink();
    setLogSink(sink);
  });

  afterEach(() => {
    setLogSink(null);
  });

  describe("logInfo()", () => {
    it("hands every argument to the sink as one info entry", () => {
      const details = { chunks: 3 };

      logInfo("retrieved chunks", details, 7);

      expect(sink.write).toHaveBeenCalledTimes(1);
      expect(sink.write).toHaveBeenCalledWith("info", ["retrieved chunks", details, 7]);
    });
  });

  describe("logWarn()", () => {
    it("hands every argument to the sink as one warn entry", () => {
      logWarn("rate limited", 429);

      expect(sink.write).toHaveBeenCalledWith("warn", ["rate limited", 429]);
    });
  });

  describe("logError()", () => {
    it("hands the error object itself to the sink as an error entry", () => {
      const failure = new Error("boom");

      logError("Request failed.", failure);

      expect(sink.write).toHaveBeenCalledWith("error", ["Request failed.", failure]);
    });
  });

  describe("logFatalError()", () => {
    it("hands the entry to the sink as fatal, apart from ordinary errors", () => {
      const failure = new Error("settings unreadable");

      logFatalError("Copilot failed to start.", failure);

      expect(sink.write).toHaveBeenCalledWith("fatal", ["Copilot failed to start.", failure]);
    });
  });

  describe("logMarkdownBlock()", () => {
    it("hands the lines to the sink as one Markdown block, not as a log entry", () => {
      const lines = ["", "| PATH | SCORE |", "| --- | ---: |", ""];

      logMarkdownBlock(lines);

      expect(sink.writeMarkdownBlock).toHaveBeenCalledWith(lines);
      expect(sink.write).not.toHaveBeenCalled();
    });
  });

  describe("setLogSink()", () => {
    it("keeps the order in which entries were logged", () => {
      logInfo("first");
      logWarn("second");
      logError("third");

      expect(sink.write.mock.calls).toEqual([
        ["info", ["first"]],
        ["warn", ["second"]],
        ["error", ["third"]],
      ]);
    });

    it("sends later entries only to the replacing sink once a sink is replaced", () => {
      const replacement = fakeLogSink();

      logInfo("before");
      setLogSink(replacement);
      logInfo("after");

      expect(sink.write.mock.calls).toEqual([["info", ["before"]]]);
      expect(replacement.write.mock.calls).toEqual([["info", ["after"]]]);
    });

    it("drops entries without throwing while no sink is installed https://github.com/Brevilabs/obsidian-copilot-private/issues/994", () => {
      setLogSink(null);

      expect(() => {
        logInfo("info");
        logWarn("warn");
        logError("error");
        logFatalError("fatal");
        logMarkdownBlock(["| a |"]);
      }).not.toThrow();
      expect(sink.write).not.toHaveBeenCalled();
      expect(sink.writeMarkdownBlock).not.toHaveBeenCalled();
    });
  });
});
