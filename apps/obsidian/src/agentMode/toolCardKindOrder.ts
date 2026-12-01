import type { ToolCardKind } from "@/agentMode/ui/activityGroups";
import { interactiveCardKind, taskLaunchCardKind } from "@/agentMode/ui/toolCardKinds";
import { agentToolLineKind } from "@/agents/agentMode/agentToolLineKind";
import { memorySaveCardKind } from "@/agents/agentMode/memorySaveCards";
import { excalidrawCardKind } from "@/excalidraw/agentMode/excalidrawCardKind";
import { miyoCardKind } from "@/miyo/agentMode/miyoCardKind";

export const TOOL_CARD_KINDS: readonly ToolCardKind[] = [
  memorySaveCardKind,
  agentToolLineKind,
  taskLaunchCardKind,
  excalidrawCardKind,
  miyoCardKind,
  interactiveCardKind,
];
