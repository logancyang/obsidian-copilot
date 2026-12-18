import type {
  HostedTool,
  McpToolDefinition,
  ToolListing,
} from "@/agentMode/session/copilotMcpServer";
import type { SaveMemoryCaller } from "@/agents/agentMode/saveMemoryTool";
import type { ChatStateHost } from "@/agentMode/session/chatExtension";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { getCustomAgentsGate } from "@/agents/customAgentsGate";
import { err2String } from "@/utils";

export const UPDATE_INSTRUCTION_TOOL_NAME = "update_instruction";
const UNAVAILABLE_TEXT = "Copilot Teammates isn't available right now. Tell the user.";

export interface UpdateInstructionToolHost {
  store: Pick<CustomAgentStore, "getAgents" | "updateInstruction">;
  callerOf: (chat: ChatStateHost | null) => SaveMemoryCaller | null;
}

const UPDATE_INSTRUCTION_TOOL: McpToolDefinition = Object.freeze({
  name: UPDATE_INSTRUCTION_TOOL_NAME,
  // Once the user had asked for one change in a chat, a weaker model also rewrote the instruction for a plain "from now on" rule, so the description rules that out.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1171
  description:
    'Replace your instruction with a new one. Call it only when the user\'s latest message itself asks you to change your instruction. A message that only gives you a rule or takes work off you ("from now on…", "you don\'t need to…") goes to save_memory, even when it goes against your instruction or the user had you change your instruction earlier in the chat.',
  inputSchema: {
    type: "object",
    properties: {
      instruction: {
        type: "string",
        description:
          "Your whole new instruction, written to you in the second person. Keep every part of the current one the user didn't ask to change.",
      },
    },
    required: ["instruction"],
  },
  // The user asked for the change in their message, so a coding agent's approval would ask a second time; read-only is the one mark every agent runs without asking, and it also runs in Plan mode, so the call refuses Plan.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1171
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  // Claude Code defers MCP tools behind tool search, hiding the description that says when to call it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1171
  _meta: { "anthropic/alwaysLoad": true },
});

export function createUpdateInstructionTool(host: UpdateInstructionToolHost): HostedTool {
  return {
    definition: UPDATE_INSTRUCTION_TOOL,
    turnedOffText: UNAVAILABLE_TEXT,
    // Listed exactly where save_memory is: OpenCode lists a folder's tools once for every chat in it, so the call turns down the chats that aren't an agent.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1171
    listedAs: ({ shared, agentSlug }: ToolListing) =>
      getCustomAgentsGate() === "full" &&
      (shared ? host.store.getAgents().length > 0 : agentSlug !== undefined)
        ? UPDATE_INSTRUCTION_TOOL
        : null,
    call: async (args, chat) => {
      const { instruction } = (args ?? {}) as Record<string, unknown>;
      if (typeof instruction !== "string" || !instruction.trim()) {
        return { text: "instruction must be a non-empty string.", isError: true };
      }
      if (getCustomAgentsGate() !== "full") return { text: UNAVAILABLE_TEXT, isError: false };
      const caller = host.callerOf(chat);
      const agent = host.store
        .getAgents()
        .find((candidate) => candidate.slug === caller?.session.agentSlug);
      if (!caller || !agent) {
        return {
          text: `This chat has no instruction to change. Don't call ${UPDATE_INSTRUCTION_TOOL_NAME} again.`,
          isError: false,
        };
      }
      // A chat in Plan mode changes nothing, and an asked agent follows the mode of the chat that asked it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1171
      if ([caller.session, caller.askedFrom].some((s) => s?.getState()?.mode?.current === "plan")) {
        return {
          text: "Nothing changed: you can't change your instruction in this mode. Tell the user.",
          isError: false,
        };
      }
      try {
        await host.store.updateInstruction(agent.slug, `${instruction.trim()}\n`);
      } catch (error) {
        return { text: `Couldn't change your instruction: ${err2String(error)}`, isError: true };
      }
      return {
        text: "Changed. Follow the new instruction from now on, and tell the user in one line that you changed it.",
        isError: false,
      };
    },
  };
}
