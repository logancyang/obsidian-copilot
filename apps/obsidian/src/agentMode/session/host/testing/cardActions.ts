import type { ChatExtension, ChatStateHost } from "@/agentMode/session/chatExtension";
import { actOnChatCard } from "@/agentMode/session/host/chatCommands";

export function cardActionsOn(
  chat: ChatStateHost,
  kind: ChatExtension<unknown>
): (action: string, args?: unknown) => void {
  return (action, args) => void actOnChatCard(chat, { cardKey: kind.key.id, action, args }, [kind]);
}
