import type { AgentSession } from "@/agentMode/session/AgentSession";

export type TabDotChat = Pick<AgentSession, "getStatus" | "getNeedsAttention" | "store">;

function askedAgentAwaitsPermission(chat: TabDotChat): boolean {
  return chat.store
    .getDisplayMessages()
    .some((message) => message.agentMentions?.some((run) => run.status === "permission"));
}

export function tabDot(chat: TabDotChat, active = false): boolean {
  const status = chat.getStatus();
  if (status === "running") return false;
  // An asked agent's permission card arrives while the chat that asked is idle, so no turn of that chat ends to call the user back.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/948
  if (!active && askedAgentAwaitsPermission(chat)) return true;
  return chat.getNeedsAttention() || status === "error";
}
