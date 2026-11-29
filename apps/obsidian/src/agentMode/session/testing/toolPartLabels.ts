import { mergeToolCallUpdate, type ToolPartLabels } from "@/agentMode/session/messageParts";
import type { AgentMessagePart } from "@/agentMode/session/types";

type ToolCallPart = Extract<AgentMessagePart, { kind: "tool_call" }>;

export const TEST_VAULT_BASE = "/Users/me/vault";

export const TEST_TOOL_PART_LABELS: ToolPartLabels = Object.freeze({
  vaultBase: TEST_VAULT_BASE,
  labelCopilotTool: () => null,
});

export function hostToolPart(
  part: ToolCallPart,
  labels: ToolPartLabels = TEST_TOOL_PART_LABELS
): ToolCallPart {
  return mergeToolCallUpdate(part, { toolCallId: part.id }, labels) as ToolCallPart;
}
