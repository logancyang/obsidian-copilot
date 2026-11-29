import { lastOutputLine } from "@copilot/protocol/taskOutput";

describe("taskOutput", () => {
  describe("lastOutputLine()", () => {
    it("returns the last line with text, ignoring trailing blank lines", () => {
      expect(lastOutputLine("line 1\nline 2\n\n  \n")).toBe("line 2");
    });

    it("returns an empty string for empty output", () => {
      expect(lastOutputLine("")).toBe("");
    });
  });
});
