import type { BackendId } from "@copilot/protocol/backendState";
import type { ProjectScopeId } from "@copilot/protocol/scope";
import type { AgentSessionStatus, LiveChatId } from "@copilot/protocol/session";

export interface ChatTab {
  liveChatId: LiveChatId;
  backendId: BackendId;
  projectId: ProjectScopeId;
  status: AgentSessionStatus;
  label: string | null;
  needsAttention: boolean;
}

export type TabExtension<T extends ChatTab> = Omit<T, keyof ChatTab>;
