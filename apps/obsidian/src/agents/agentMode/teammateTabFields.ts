import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { LiveChatTab } from "@/agentMode/session/types";
import type { TabExtension } from "@copilot/protocol/tabs";

export function teammateTabFields(
  chat: Pick<AgentSession, "agentSlug" | "store">
): TabExtension<LiveChatTab> {
  const messages = chat.store.getDisplayMessages();
  const waitsOn = (status: string) =>
    messages.some((message) => message.agentMentions?.some((run) => run.status === status));
  return {
    agentSlug: chat.agentSlug,
    askedAgentWaitsOn: waitsOn("permission")
      ? "permission"
      : waitsOn("question")
        ? "question"
        : null,
  };
}
