import {
  createInitialReasoningState,
  extractFirstSentence,
  parseReasoningBlock,
  serializeReasoningBlock,
  summarizeToolCall,
  summarizeToolResult,
} from "./AgentReasoningState";

describe("AgentReasoningState", () => {
  describe("createInitialReasoningState()", () => {
    it("starts idle with no start time, no elapsed seconds and no steps", () => {
      expect(createInitialReasoningState()).toEqual({
        status: "idle",
        startTime: null,
        elapsedSeconds: 0,
        steps: [],
      });
    });
  });

  describe("summarizeToolCall()", () => {
    it("describes a file write by the written file's name", () => {
      expect(summarizeToolCall("writeFile", { path: "Projects/Plan.md" })).toBe(
        `Writing to "Plan.md"`
      );
      expect(summarizeToolCall("writeFile")).toBe("Writing to file");
    });
  });

  describe("summarizeToolResult()", () => {
    it("reports a successful file listing as done", () => {
      expect(summarizeToolResult("getFileTree", { success: true })).toBe(
        "Retrieved vault file tree"
      );
    });

    it("reports a failed call as the call summary followed by failed", () => {
      expect(
        summarizeToolResult("writeFile", { success: false }, undefined, {
          path: "Projects/Plan.md",
        })
      ).toBe(`Writing to "Plan.md" failed`);
    });
  });

  describe("serializeReasoningBlock()", () => {
    it("writes status, elapsed seconds and step summaries into a hidden comment", () => {
      const block = serializeReasoningBlock({
        status: "complete",
        startTime: 1000,
        elapsedSeconds: 7,
        steps: [
          { timestamp: 1, summary: "Searching the vault" },
          { timestamp: 2, summary: "Reading note" },
        ],
      });

      expect(block).toBe(
        '<!--AGENT_REASONING:complete:7:["Searching the vault","Reading note"]-->'
      );
    });

    it("writes nothing while the state is idle", () => {
      expect(serializeReasoningBlock(createInitialReasoningState())).toBe("");
    });
  });

  describe("parseReasoningBlock()", () => {
    it("recovers a serialized block and returns the message text that follows it", () => {
      const block = serializeReasoningBlock({
        status: "collapsed",
        startTime: null,
        elapsedSeconds: 12,
        steps: [{ timestamp: 1, summary: "Searching the vault" }],
      });

      expect(parseReasoningBlock(`${block}\n\nHere is the answer.`)).toEqual({
        hasReasoning: true,
        status: "collapsed",
        elapsedSeconds: 12,
        steps: ["Searching the vault"],
        contentAfter: "Here is the answer.",
      });
    });

    it("returns null when the content carries no reasoning block", () => {
      expect(parseReasoningBlock("Plain answer")).toBeNull();
    });

    it("keeps the block with no steps when its step list is not valid JSON", () => {
      expect(parseReasoningBlock("<!--AGENT_REASONING:complete:3:not-json-->Answer")).toEqual({
        hasReasoning: true,
        status: "complete",
        elapsedSeconds: 3,
        steps: [],
        contentAfter: "Answer",
      });
    });
  });

  describe("extractFirstSentence()", () => {
    it("returns the first non-blank line of the content", () => {
      expect(extractFirstSentence("\n  Let me search your notes.\nThen I will read one.")).toBe(
        "Let me search your notes."
      );
    });

    it("truncates a long first line to 100 characters ending in an ellipsis", () => {
      const result = extractFirstSentence("a".repeat(150));

      expect(result).toBe(`${"a".repeat(97)}...`);
    });

    it("returns null for blank content", () => {
      expect(extractFirstSentence("  \n ")).toBeNull();
    });
  });
});
