import type { TurnFileChange } from "@/agentMode/session/types";
import type { LiveChatId } from "@copilot/protocol/session";

export interface PlanPreview {
  proposalId: string;
  planMarkdown: string;
  title?: string;
  liveChatId: LiveChatId;
}

export interface ChatDesktopViews {
  openTurnDiff: (change: TurnFileChange, turnId: string) => void;
  openPlanPreview: (preview: PlanPreview) => void;
  closePlanPreview: (proposalId: string) => void;
}
