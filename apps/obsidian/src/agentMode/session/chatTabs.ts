import type { ProjectScopeId } from "./scope";
import type { BackendId } from "./types";

export const CHAT_TABS_STORAGE_KEY = "copilot:chat-tabs:v1";

export interface SavedChatTab {
  notePath: string;
  projectId: ProjectScopeId;
  backendId: BackendId;
  label: string | null;
  agentSlug: string | null;
}

export interface ChatTabsSnapshot {
  activeProjectId: ProjectScopeId;
  tabs: readonly SavedChatTab[];
  selectedNotes: Readonly<Record<ProjectScopeId, string>>;
}

export interface ChatTabsStorage {
  load(): unknown;
  save(snapshot: ChatTabsSnapshot): void;
}

export function parseChatTabsSnapshot(value: unknown): ChatTabsSnapshot | null {
  const snapshot = value as Partial<ChatTabsSnapshot> | null | undefined;
  if (typeof snapshot?.activeProjectId !== "string" || !Array.isArray(snapshot.tabs)) return null;
  if (typeof snapshot.selectedNotes !== "object" || snapshot.selectedNotes === null) return null;
  return snapshot as ChatTabsSnapshot;
}
