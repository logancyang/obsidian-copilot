import type { AgentSessionListener } from "@/agentMode/session/AgentSession";
import { AgentMessageStore } from "@/agentMode/session/AgentMessageStore";
import type { HostTabs, TabChat, TabsManager } from "@/agentMode/session/host/chatTabs";
import { EMPTY_CLIENT_VIEW, type ClientView } from "@copilot/protocol/view";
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
  readonly created: string[] = [];
  readonly detached: Array<[string, string]> = [];
  readonly renamed: Array<[string, string | null]> = [];
  readonly views = new Map<string, ClientView>();
  readonly closedViews: string[] = [];
  readonly entered: Array<[string, string]> = [];
  starting = false;
  createSession: (view: string) => Promise<unknown> = async (view) => {
    this.created.push(view);
    return null;
  };
  enterProject: (view: string, projectId: string) => Promise<boolean> = async (view, projectId) => {
    this.entered.push([view, projectId]);
    this.setView(view, { scopeId: projectId });
    return true;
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

  detachSessionFromTab(view: string, id: string): void {
    this.detached.push([view, id]);
  }

  renameSession(id: string, label: string | null): void {
    this.renamed.push([id, label]);
  }

  getSession(id: string): FakeTabChat | null {
    return this.chats.find((chat) => chat.internalId === id) ?? null;
  }

  openView(view: string): void {
    this.views.set(view, EMPTY_CLIENT_VIEW);
  }

  closeView(view: string): void {
    this.views.delete(view);
    this.closedViews.push(view);
  }

  getView(view: string): ClientView {
    return this.views.get(view) ?? EMPTY_CLIENT_VIEW;
  }

  showChat(view: string, id: string | null): void {
    this.setView(view, { shown: id });
  }

  setView(view: string, next: Partial<ClientView>): void {
    this.views.set(view, { ...this.getView(view), ...next });
    for (const listener of this.listeners) listener();
  }

  change(next: { chats?: FakeTabChat[]; starting?: boolean }): void {
    if (next.chats) this.chats = next.chats;
    if (next.starting !== undefined) this.starting = next.starting;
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
