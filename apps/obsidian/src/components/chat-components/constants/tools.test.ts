import { AVAILABLE_TOOLS, getToolDescription } from "./tools";

describe("tools", () => {
  describe("getToolDescription()", () => {
    it("describes each tool the @ menu offers in one line", () => {
      expect(AVAILABLE_TOOLS.map((tool) => [tool, getToolDescription(tool)])).toEqual([
        ["@vault", "Search through your vault for relevant information"],
        ["@websearch", "Search the web for information"],
        ["@composer", "Edit existing notes or create new notes."],
        ["@memory", "Save information to user memory"],
      ]);
    });

    it("returns an empty description for a name that is not a tool", () => {
      expect(getToolDescription("@unknown")).toBe("");
    });
  });
});
