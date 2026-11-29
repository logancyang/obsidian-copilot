import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { LiveChatTab } from "@/agentMode/session/types";
import type { TabExtension } from "@copilot/protocol/tabs";

export type TabDot = "waiting" | "done" | "error";

export type TabDotTab = Pick<LiveChatTab, "status" | "needsAttention" | "askedAgentWaitsOn">;

const DOT_URGENCY: readonly TabDot[] = ["error", "done", "waiting"];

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

// A chat's dot says why it wants the user: orange while it or an agent it asked waits on the user, green once it is done while the user was elsewhere.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/948
export function tabDot(tab: TabDotTab, active = false): TabDot | null {
  const { status } = tab;
  if (status === "running") return null;
  // An asked agent's permission card arrives while the chat that asked is idle, so no turn of that chat ends to call the user back.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/948
  if (!active && tab.askedAgentWaitsOn === "permission") return "waiting";
  if (!tab.needsAttention) return status === "error" ? "error" : null;
  return status === "awaiting_permission" || tab.askedAgentWaitsOn !== null ? "waiting" : "done";
}

// A dotted chat moved into the "…" menu would go unseen, so the menu's button carries the most urgent of their dots.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/948
export function overflowDot(dots: readonly (TabDot | null)[]): TabDot | null {
  return dots.reduce<TabDot | null>(
    (urgent, dot) =>
      dot && (!urgent || DOT_URGENCY.indexOf(dot) > DOT_URGENCY.indexOf(urgent)) ? dot : urgent,
    null
  );
}
