import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { HostSliceSource } from "@/agentMode/session/host/SessionHost";
import type { LiveChatTab } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { CommandRefusalCode, CommandResult, HostCommand } from "@copilot/protocol/commands";
import type { ChatTab, TabExtension } from "@copilot/protocol/tabs";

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
  createSession(): Promise<unknown>;
  detachSessionFromTab(id: string): void;
  renameSession(id: string, label: string | null): void;
  setTabStripShown(shown: boolean): void;
}

export interface HostTabs {
  readonly tabs: HostSliceSource<readonly LiveChatTab[]>;
  readonly isCreatingChat: HostSliceSource<boolean>;
  run(command: HostCommand, from: object): Promise<CommandResult>;
}

const EMPTY_TABS: readonly LiveChatTab[] = Object.freeze([]);

const OK: CommandResult = Object.freeze({ ok: true });

function refuse(code: CommandRefusalCode, message: string): CommandResult {
  return { ok: false, code, message };
}

export const NO_HOST_TABS: HostTabs = {
  tabs: { read: () => EMPTY_TABS, subscribe: () => () => {} },
  isCreatingChat: { read: () => false, subscribe: () => () => {} },
  run: async () => refuse("unsupported", "This host has no tabs."),
};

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
  // Every client that shows a tab strip keeps the chats in it open, so the host lets them go only once no client shows one. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
  const showingStrip = new Set<object>();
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

  const run = async (command: HostCommand, from: object): Promise<CommandResult> => {
    switch (command.name) {
      case "createChat":
        if (manager.getIsStarting()) return refuse("busy", "A chat is already starting.");
        try {
          await manager.createSession();
          return OK;
        } catch (error) {
          // An exception's text can name local paths, and a result can cross to another device, so the error stays in the host's log. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
          logError("[AgentMode] createChat failed", error);
          return refuse("failed", "The host could not start a chat.");
        }
      case "closeTab":
        if (typeof command.liveChatId !== "string") return refuse("invalid", "No chat named.");
        if (!hasTab(command.liveChatId)) return refuse("unknown_chat", "That chat has no tab.");
        manager.detachSessionFromTab(command.liveChatId);
        return OK;
      case "renameChat":
        if (typeof command.liveChatId !== "string" || typeof command.label !== "string") {
          return refuse("invalid", "A rename needs a chat and a name.");
        }
        if (!hasTab(command.liveChatId)) return refuse("unknown_chat", "That chat has no tab.");
        manager.renameSession(command.liveChatId, command.label);
        return OK;
      case "setTabStripShown":
        if (typeof command.shown !== "boolean")
          return refuse("invalid", "Shown must be yes or no.");
        if (command.shown) showingStrip.add(from);
        else showingStrip.delete(from);
        manager.setTabStripShown(showingStrip.size > 0);
        return OK;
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
    run,
  };
}
