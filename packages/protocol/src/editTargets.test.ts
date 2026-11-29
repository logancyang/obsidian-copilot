import { diffTargetPaths } from "@copilot/protocol/editTargets";

describe("editTargets", () => {
  describe("diffTargetPaths()", () => {
    it("collects each diff output's path once, in arrival order", () => {
      expect(
        diffTargetPaths([
          { type: "diff", path: "notes/b.md" },
          { type: "content" },
          { type: "diff", path: "notes/a.md" },
          { type: "diff", path: "notes/b.md" },
        ])
      ).toEqual(["notes/b.md", "notes/a.md"]);
    });

    it("returns nothing for a call with no outputs", () => {
      expect(diffTargetPaths(undefined)).toEqual([]);
      expect(diffTargetPaths([{ type: "diff", path: "" }])).toEqual([]);
    });
  });
});
