import type { ChatCardServices } from "@/agentMode/chatCardSlotOrder";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { ViewId } from "@/agentMode/session/types";
import { openReportIssueModal } from "@/agentMode/ui/ReportIssueModal";
import { startCustomAgentChat } from "@/agents/agentMode/agentChats";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import type CopilotPlugin from "@/main";
import { setSettings } from "@/settings/model";

export function desktopChatCardServices(
  plugin: CopilotPlugin,
  chats: AgentSessionManager,
  view: ViewId
): ChatCardServices {
  return {
    openReportIssue: (options) => void openReportIssueModal(plugin, options),
    turnOffFeedbackOffers: () =>
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, offerFeedbackCards: false } })),
    connections: plugin.connectionManager,
    openCreateTeammate: (options) => new CreateAgentModal(plugin.app, options).open(),
    startTeammateChat: (agent) => startCustomAgentChat(chats, view, agent),
  };
}
