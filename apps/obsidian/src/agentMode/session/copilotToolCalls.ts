import { humanizeToolName } from "@/lib/toolName";
import { COPILOT_MCP_SERVER_NAME } from "@/agentMode/session/copilotMcpServer";
import type { CopilotToolUse } from "@copilot/protocol/toolCalls";

export type { CopilotToolCall, CopilotToolUse } from "@copilot/protocol/toolCalls";

export function toolInputRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function directCopilotToolUse(
  mcpServer: string | undefined,
  toolName: string | undefined,
  input: unknown
): CopilotToolUse | undefined {
  if (mcpServer !== COPILOT_MCP_SERVER_NAME || !toolName) return undefined;
  return { calls: [{ name: toolName, args: toolInputRecord(input) }] };
}

export function toolUseLabel(
  use: CopilotToolUse | undefined,
  labelTool: (name: string) => string | null
): string | null {
  const label = [
    ...new Set(
      use?.calls.map(
        ({ name }) => labelTool(name) ?? `${COPILOT_MCP_SERVER_NAME} · ${humanizeToolName(name)}`
      )
    ),
  ].join(", ");
  if (!label) return null;
  return use?.wrapper ? `${use.wrapper} · ${label}` : label;
}
