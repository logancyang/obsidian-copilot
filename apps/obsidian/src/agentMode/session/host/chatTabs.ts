import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { HostSliceSource } from "@/agentMode/session/host/SessionHost";
import type { LiveChatTab, ViewId } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type {
  CommandRefusal,
  CommandRefusalCode,
  CommandResult,
  HostCommand,
} from "@copilot/protocol/commands";
import type { ProjectScopeId } from "@copilot/protocol/scope";
import type { ChatTab, TabExtension } from "@copilot/protocol/tabs";
import type { ClientView } from "@copilot/protocol/view";

export type TabChat = Pick<
  AgentSession,
  | "internalId"
  | "backendId"
  | "projectId"
  | "agentSlug"
  | "store"
  | "getStatus"
  | "getLabel"
  | "getNeedsAttention"
  | "subscribe"
>;

export interface TabsManager {
  subscribe(listener: () => void): () => void;
  getTabbedSessions(): readonly TabChat[];
  getIsStarting(): boolean;
  getSession(id: string): object | null;
  createSession(view: ViewId): Promise<unknown>;
  detachSessionFromTab(view: ViewId, id: string): void;
  renameSession(id: string, label: string | null): void;
  openView(view: ViewId): void;
  closeView(view: ViewId): void;
  getView(view: ViewId): ClientView;
  showChat(view: ViewId, id: string | null): void;
  enterProject(view: ViewId, projectId: ProjectScopeId): Promise<boolean>;
}

export interface HostViews {
  open(): ViewId;
  close(view: ViewId): void;
  read(view: ViewId): ClientView;
  subscribe(onChange: () => void): () => void;
}

export interface HostTabs {
  readonly tabs: HostSliceSource<readonly LiveChatTab[]>;
  readonly isCreatingChat: HostSliceSource<boolean>;
  readonly views: HostViews;
  run(command: HostCommand, view: ViewId): Promise<CommandResult<never>>;
}

const EMPTY_TABS: readonly LiveChatTab[] = Object.freeze([]);

const OK: CommandResult<never> = Object.freeze({ ok: true });

function refuse(code: CommandRefusalCode, message: string): CommandRefusal {
  return { ok: false, code, message };
}

function chatTab(chat: TabChat): ChatTab {
  return {
    liveChatId: chat.internalId,
    backendId: chat.backendId,
    projectId: chat.projectId,
    status: chat.getStatus(),
    label: chat.getLabel(),
    needsAttention: chat.getNeedsAttention(),
  };
}

export function chatTabs(
  manager: TabsManager,
  extend: (chat: TabChat) => TabExtension<LiveChatTab>
): HostTabs {
  let last: { tabs: readonly LiveChatTab[]; json: string } | null = null;
  const hasTab = (id: unknown) =>
    manager.getTabbedSessions().some((chat) => chat.internalId === id);

  const tabs: HostSliceSource<readonly LiveChatTab[]> = {
    read() {
      const next = manager
        .getTabbedSessions()
        .map((chat): LiveChatTab => ({ ...extend(chat), ...chatTab(chat) }));
      const json = JSON.stringify(next);
      // A tab changes on every streamed reply chunk's notification, and a new list is a new op and a re-render, so an unchanged tab set keeps the list it had. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
      if (last?.json !== json) last = { tabs: next.length === 0 ? EMPTY_TABS : next, json };
      return last.tabs;
    },
    subscribe(onChange) {
      const watched = new Map<string, () => void>();
      const sync = () => {
        const tabbed = new Set<string>();
        for (const chat of manager.getTabbedSessions()) {
          tabbed.add(chat.internalId);
          if (watched.has(chat.internalId)) continue;
          watched.set(
            chat.internalId,
            chat.subscribe({
              onMessagesChanged: onChange,
              onStatusChanged: onChange,
              onLabelChanged: onChange,
              onNeedsAttentionChanged: onChange,
            })
          );
        }
        for (const [id, stop] of watched) {
          if (tabbed.has(id)) continue;
          stop();
          watched.delete(id);
        }
      };
      sync();
      const stopManager = manager.subscribe(() => {
        sync();
        onChange();
      });
      return () => {
        stopManager();
        for (const stop of watched.values()) stop();
        watched.clear();
      };
    },
  };

  let lastView = 0;
  const run = async (command: HostCommand, view: ViewId): Promise<CommandResult<never>> => {
    switch (command.name) {
      case "createChat":
        try {
          await manager.createSession(view);
          return OK;
        } catch (error) {
          // An exception's text can name local paths, and a result can cross to another device, so the error stays in the host's log. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
          logError("[AgentMode] createChat failed", error);
          return refuse("failed", "The host could not start a chat.");
        }
      case "closeTab":
        if (typeof command.liveChatId !== "string") return refuse("invalid", "No chat named.");
        if (!hasTab(command.liveChatId)) return refuse("unknown_chat", "That chat has no tab.");
        manager.detachSessionFromTab(view, command.liveChatId);
        return OK;
      case "renameChat":
        if (typeof command.liveChatId !== "string" || typeof command.label !== "string") {
          return refuse("invalid", "A rename needs a chat and a name.");
        }
        if (!hasTab(command.liveChatId)) return refuse("unknown_chat", "That chat has no tab.");
        manager.renameSession(command.liveChatId, command.label);
        return OK;
      case "showChat":
        if (command.liveChatId !== null && typeof command.liveChatId !== "string") {
          return refuse("invalid", "No chat named.");
        }
        if (command.liveChatId !== null && !manager.getSession(command.liveChatId)) {
          return refuse("unknown_chat", "That chat is not open.");
        }
        manager.showChat(view, command.liveChatId);
        return OK;
      case "enterScope":
        if (typeof command.scopeId !== "string") return refuse("invalid", "No project named.");
        try {
          if (await manager.enterProject(view, command.scopeId)) return OK;
          return refuse("invalid", "The host has no such project.");
        } catch (error) {
          logError("[AgentMode] enterScope failed", error);
          return refuse("failed", "The host could not open that project.");
        }
      default:
        return refuse("invalid", "The host does not know this command.");
    }
  };

  return {
    tabs,
    isCreatingChat: {
      read: () => manager.getIsStarting(),
      subscribe: (onChange) => manager.subscribe(onChange),
    },
    views: {
      open: () => {
        const view = `connection-${++lastView}`;
        manager.openView(view);
        return view;
      },
      close: (view) => manager.closeView(view),
      read: (view) => manager.getView(view),
      subscribe: (onChange) => manager.subscribe(onChange),
    },
    run,
  };
}
