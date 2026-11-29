import type { AgentSessionListener } from "@/agentMode/session/AgentSession";
import { AgentMessageStore } from "@/agentMode/session/AgentMessageStore";
import type { HostTabs, TabChat, TabsManager } from "@/agentMode/session/host/chatTabs";
import { EMPTY_CLIENT_VIEW } from "@copilot/protocol/view";
import type { LiveChatTab } from "@/agentMode/session/types";
import { TEST_TRANSCRIPT_SOURCES } from "@/agentMode/session/testing/transcriptSources";
import type { AgentSessionStatus } from "@copilot/protocol/session";

export interface FakeTabChatFields {
  backendId?: string;
  projectId?: string;
  agentSlug?: string | null;
  status?: AgentSessionStatus;
  label?: string | null;
  needsAttention?: boolean;
}

export class FakeTabChat implements TabChat {
  readonly listeners = new Set<AgentSessionListener>();
  readonly store = new AgentMessageStore(TEST_TRANSCRIPT_SOURCES);
  readonly backendId: string;
  readonly projectId: string;
  readonly agentSlug: string | null;
  private status: AgentSessionStatus;
  private label: string | null;
  private needsAttention: boolean;

  constructor(
    readonly internalId: string,
    fields: FakeTabChatFields = {}
  ) {
    this.backendId = fields.backendId ?? "claude";
    this.projectId = fields.projectId ?? "__global__";
    this.agentSlug = fields.agentSlug ?? null;
    this.status = fields.status ?? "idle";
    this.label = fields.label ?? null;
    this.needsAttention = fields.needsAttention ?? false;
  }

  subscribe(listener: AgentSessionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getStatus(): AgentSessionStatus {
    return this.status;
  }

  getLabel(): string | null {
    return this.label;
  }

  getNeedsAttention(): boolean {
    return this.needsAttention;
  }

  setStatus(status: AgentSessionStatus): void {
    this.status = status;
    for (const listener of this.listeners) listener.onStatusChanged(status);
  }

  setLabel(label: string | null): void {
    this.label = label;
    for (const listener of this.listeners) listener.onLabelChanged?.();
  }

  setNeedsAttention(needsAttention: boolean): void {
    this.needsAttention = needsAttention;
    for (const listener of this.listeners) listener.onNeedsAttentionChanged?.(needsAttention);
  }
}

export class FakeTabsManager implements TabsManager {
  readonly listeners = new Set<() => void>();
  readonly created: number[] = [];
  readonly detached: string[] = [];
  readonly renamed: Array<[string, string | null]> = [];
  starting = false;
  activeId: string | null = null;
  activeProjectId = "__global__";
  createSession: () => Promise<unknown> = async () => {
    this.created.push(this.created.length + 1);
    return null;
  };

  constructor(public chats: FakeTabChat[] = []) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getTabbedSessions(): readonly TabChat[] {
    return this.chats;
  }

  getIsStarting(): boolean {
    return this.starting;
  }

  detachSessionFromTab(id: string): void {
    this.detached.push(id);
  }

  renameSession(id: string, label: string | null): void {
    this.renamed.push([id, label]);
  }

  getActiveSession(): { internalId: string } | null {
    return this.activeId ? { internalId: this.activeId } : null;
  }

  getActiveProjectId(): string {
    return this.activeProjectId;
  }

  change(next: {
    chats?: FakeTabChat[];
    starting?: boolean;
    activeId?: string | null;
    activeProjectId?: string;
  }): void {
    if (next.chats) this.chats = next.chats;
    if (next.starting !== undefined) this.starting = next.starting;
    if (next.activeId !== undefined) this.activeId = next.activeId;
    if (next.activeProjectId !== undefined) this.activeProjectId = next.activeProjectId;
    for (const listener of this.listeners) listener();
  }
}

const NO_TABS: readonly LiveChatTab[] = Object.freeze([]);

export const NO_HOST_TABS: HostTabs = {
  tabs: { read: () => NO_TABS, subscribe: () => () => {} },
  isCreatingChat: { read: () => false, subscribe: () => () => {} },
  views: {
    open: () => "view",
    close: () => {},
    read: () => EMPTY_CLIENT_VIEW,
    subscribe: () => () => {},
  },
  run: async () => ({ ok: false, code: "unsupported", message: "This host has no tabs." }),
};
