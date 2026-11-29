import { parseReasoningBlock } from "./reasoningBlockParser";

describe("reasoningBlockParser", () => {
  describe("parseReasoningBlock()", () => {
    it("reads the status, elapsed seconds and steps of a block and returns the message text that follows it", () => {
      const block = '<!--AGENT_REASONING:collapsed:12:["Searching the vault"]-->';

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
});
