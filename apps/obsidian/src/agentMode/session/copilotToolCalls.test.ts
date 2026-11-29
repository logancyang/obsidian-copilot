import {
  toolUseLabel,
  directCopilotToolUse,
  toolInputRecord,
} from "@/agentMode/session/copilotToolCalls";

describe("copilotToolCalls", () => {
  describe("toolInputRecord()", () => {
    it("returns an object input as its fields and anything else as no fields", () => {
      expect(toolInputRecord({ query: "Orion" })).toEqual({ query: "Orion" });
      expect(toolInputRecord("query")).toEqual({});
      expect(toolInputRecord(undefined)).toEqual({});
    });
  });

  describe("directCopilotToolUse()", () => {
    it("says a call on Copilot's server runs its tool with its input as arguments", () => {
      expect(directCopilotToolUse("obsidian-copilot", "notion_search", { query: "Orion" })).toEqual(
        { calls: [{ name: "notion_search", args: { query: "Orion" } }] }
      );
    });

    it.each([
      ["a call on another server", "notion", "notion_search"],
      ["a call without a tool name", "obsidian-copilot", undefined],
      ["a native tool", undefined, "Read"],
    ])("returns undefined for %s", (_name, server, tool) => {
      expect(directCopilotToolUse(server, tool, {})).toBeUndefined();
    });
  });
  describe("toolUseLabel()", () => {
    const labelTool = (name: string) => (name === "notion_search" ? "Notion · Search" : null);

    it("shows the label the labeller gives a direct call", () => {
      expect(toolUseLabel({ calls: [{ name: "notion_search", args: {} }] }, labelTool)).toBe(
        "Notion · Search"
      );
    });

    it("reads older saved canonical calls in first-call order with duplicate names shown once, naming a tool the labeller doesn't know after Copilot's server (https://github.com/Brevilabs/obsidian-copilot-private/issues/875)", () => {
      expect(
        toolUseLabel(
          {
            wrapper: "Execute",
            calls: [
              { name: "notion_search", args: {} },
              { name: "send_feedback", code: "legacy call" },
              { name: "notion_search", args: { query: "Orion" } },
            ],
          },
          labelTool
        )
      ).toBe("Execute · Notion · Search, obsidian-copilot · Send feedback");
    });

    it("returns no label before metadata arrives or when no tool ran (https://github.com/Brevilabs/obsidian-copilot-private/issues/875)", () => {
      expect(toolUseLabel(undefined, labelTool)).toBeNull();
      expect(toolUseLabel({ calls: [] }, labelTool)).toBeNull();
    });
  });
});
