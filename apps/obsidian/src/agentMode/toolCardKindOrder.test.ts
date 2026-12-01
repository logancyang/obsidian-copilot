import { TOOL_CARD_KINDS } from "@/agentMode/toolCardKindOrder";
import type { ToolCardKind } from "@/agentMode/ui/activityGroups";
import { interactiveCardKind, taskLaunchCardKind } from "@/agentMode/ui/toolCardKinds";
import { agentToolLineKind } from "@/agents/agentMode/agentToolLineKind";
import { memorySaveCardKind } from "@/agents/agentMode/memorySaveCards";
import { excalidrawCardKind } from "@/excalidraw/agentMode/excalidrawCardKind";
import { miyoCardKind } from "@/miyo/agentMode/miyoCardKind";

const KIND_NAMES = new Map<ToolCardKind, string>([
  [memorySaveCardKind, "saved memory"],
  [agentToolLineKind, "teammate tool line"],
  [taskLaunchCardKind, "task launch"],
  [excalidrawCardKind, "Excalidraw drawing"],
  [miyoCardKind, "Miyo search"],
  [interactiveCardKind, "interactive call"],
]);

describe("toolCardKindOrder", () => {
  describe("TOOL_CARD_KINDS", () => {
    it("lists every card kind once, in the order the trail tries them, so a call two kinds claim gets the earlier one's card (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
      expect(TOOL_CARD_KINDS.map((kind) => KIND_NAMES.get(kind) ?? "unknown kind")).toEqual([
        "saved memory",
        "teammate tool line",
        "task launch",
        "Excalidraw drawing",
        "Miyo search",
        "interactive call",
      ]);
    });
  });
});
