import { backendRegistry } from "@/agentMode/backends/registry";
import { formatChatDeleteNotice, formatChatsResultNotice } from "@/lib/chatDeleteText";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { GLOBAL_SCOPE, type ProjectScopeId } from "@/agentMode/session/scope";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { confirmStopAndArchive } from "@/agentMode/ui/RecentChatMenu";
import { logError } from "@/logger";
import type CopilotPlugin from "@/main";
import { buildChatDeepLink, getSavedChatDeepLinkId } from "@/utils/chatDeepLink";
import { extractChatTitle, parseChatTimestamp } from "@/utils/chatHistoryUtils";
import { getUrlBookmarks, isBookmarksPluginDisabled } from "@/utils/obsidianBookmarks";
import { type App, Notice, TFile } from "obsidian";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const EMPTY_CHAT_HISTORY_ITEMS = Object.freeze([]) as unknown as ChatHistoryItem[];

export interface AgentHistoryControls {
  chatHistoryItems: ChatHistoryItem[];
  historyLoaded: boolean;
  archivedChatItems: ChatHistoryItem[];
  loadChatHistory: () => Promise<void>;
  loadChat: (id: string) => Promise<void>;
  updateChatTitle: (id: string, newTitle: string) => Promise<void>;
  deleteChat: (id: string) => Promise<void>;
  deleteChats: (ids: readonly string[]) => Promise<void>;
  setChatPinned: (id: string, pinned: boolean, pinnedAt?: number) => Promise<void>;
  setChatArchived: (id: string, archived: boolean) => Promise<void>;
  setActiveChatArchived: (archived: boolean) => Promise<void>;
  archiveChats: (ids: readonly string[]) => Promise<void>;
  openSourceFile: (id: string) => Promise<void>;
  copyChatLink: (id: string) => Promise<void>;
  getChatBookmarkState: (id: string) => Promise<ChatBookmarkState>;
  setChatBookmarked: (id: string, title: string, bookmarked: boolean) => Promise<void>;
  setActiveChatBookmarked: (bookmarked: boolean) => Promise<void>;
  closeSession: (id: string) => Promise<void>;
}

function keepOrEmpty(items: ChatHistoryItem[]): ChatHistoryItem[] {
  return items.length === 0 ? EMPTY_CHAT_HISTORY_ITEMS : items;
}

export type ChatBookmarkState = "unavailable" | "off" | "bookmarked" | "not-bookmarked";
async function getChatLink(app: App, notePath: string): Promise<string | null> {
  const id = await getSavedChatDeepLinkId(app, notePath);
  return id && buildChatDeepLink(app.vault.getName(), id);
}

async function deleteChatAndBookmark(
  app: App,
  manager: AgentSessionManager,
  id: string
): Promise<{ bookmarkRemoved: boolean }> {
  const link = await getChatLink(app, id);
  await manager.deleteChatHistory(id);
  if (!link) return { bookmarkRemoved: true };
  // Obsidian's Bookmarks internals have no public API, so a failure there must not undo or hide a completed delete.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/694
  try {
    getUrlBookmarks(app)?.remove(link);
    return { bookmarkRemoved: true };
  } catch (error) {
    logError("[AgentMode] remove chat bookmark failed", error);
    return { bookmarkRemoved: false };
  }
}

function hasActiveTask(manager: AgentSessionManager, id: string): boolean {
  return manager.getRunningChatIds().has(id) || manager.getWaitingChatIds().has(id);
}

export function useAgentHistoryControls(
  manager: AgentSessionManager,
  plugin: CopilotPlugin,
  scope?: ProjectScopeId
): AgentHistoryControls {
  const [chatHistoryItems, setChatHistoryItems] = useState<ChatHistoryItem[]>([]);
  const effectiveScope = scope ?? GLOBAL_SCOPE;
  const [loadedScope, setLoadedScope] = useState<ProjectScopeId | null>(null);
  const historyLoaded = loadedScope === effectiveScope;
  const scopedChatHistoryItems = historyLoaded ? chatHistoryItems : EMPTY_CHAT_HISTORY_ITEMS;
  const visibleChatHistoryItems = useMemo(
    () => keepOrEmpty(scopedChatHistoryItems.filter((item) => item.archivedAt === undefined)),
    [scopedChatHistoryItems]
  );
  const archivedChatItems = useMemo(
    () => keepOrEmpty(scopedChatHistoryItems.filter((item) => item.archivedAt !== undefined)),
    [scopedChatHistoryItems]
  );

  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const latestScopeRef = useRef(effectiveScope);
  useEffect(() => {
    latestScopeRef.current = effectiveScope;
  }, [effectiveScope]);

  const runWithNotice = useCallback(
    async <T>(label: string, action: () => Promise<T>, rethrow = false): Promise<T | void> => {
      try {
        return await action();
      } catch (error) {
        logError(`[AgentMode] ${label} failed`, error);
        new Notice(`Failed to ${label}.`);
        if (rethrow) throw error;
      }
    },
    []
  );

  // Only the newest history request may land, and a pin retires every earlier one: a load that
  // read the notes before the pin was written would otherwise drop the row back below the divider.
  // https://github.com/logancyang/obsidian-copilot/issues/3195
  const historyRequestRef = useRef(0);

  const loadChatHistory = useCallback(async () => {
    const requestScope = scope ?? GLOBAL_SCOPE;
    const request = ++historyRequestRef.current;
    const isCurrent = () =>
      isMountedRef.current &&
      latestScopeRef.current === requestScope &&
      historyRequestRef.current === request;
    await runWithNotice("load chat history", async () => {
      const items = await manager.getChatHistoryItems(scope);
      if (isCurrent()) {
        setLoadedScope(requestScope);
        setChatHistoryItems(items);
      }
    });
  }, [manager, runWithNotice, scope]);

  // A chat note renamed or deleted outside Copilot would leave a row pointing at a path that no longer exists.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/801
  useEffect(() => {
    const { vault, metadataCache } = plugin.app;
    const listed = new Map(chatHistoryItems.map((item) => [item.id, item]));
    const reloadIfListed = (path: string) => {
      if (listed.has(path)) void loadChatHistory();
    };
    const refs = [
      vault.on("rename", (_file, oldPath) => reloadIfListed(oldPath)),
      vault.on("delete", (file) => reloadIfListed(file.path)),
    ];
    // A chat archived outside this list, as deleting its agent archives it, must leave the list without waiting for the next visit.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/940
    const archiveRef = metadataCache.on("changed", (file, _data, cache) => {
      const item = listed.get(file.path);
      if (item && parseChatTimestamp(cache.frontmatter?.archivedAt) !== item.archivedAt) {
        void loadChatHistory();
      }
    });
    return () => {
      refs.forEach((ref) => vault.offref(ref));
      metadataCache.offref(archiveRef);
    };
  }, [plugin, chatHistoryItems, loadChatHistory]);

  const loadChat = useCallback(
    async (id: string) => {
      await runWithNotice("load chat", () => plugin.loadChatById(id));
    },
    [plugin, runWithNotice]
  );

  const updateChatTitle = useCallback(
    async (id: string, newTitle: string) => {
      await runWithNotice(
        "update chat title",
        async () => {
          await manager.updateChatTitle(id, newTitle);
          await loadChatHistory();
        },
        true
      );
    },
    [manager, loadChatHistory, runWithNotice]
  );

  const deleteChat = useCallback(
    async (id: string) => {
      try {
        await runWithNotice(
          "delete chat",
          async () => {
            const item = chatHistoryItems.find((chat) => chat.id === id);
            const { bookmarkRemoved } = await deleteChatAndBookmark(plugin.app, manager, id);
            new Notice(
              formatChatDeleteNotice(item?.backendId ? backendRegistry[item.backendId] : undefined)
            );
            if (!bookmarkRemoved) new Notice("Failed to remove chat bookmark.");
          },
          true
        );
      } finally {
        await loadChatHistory();
      }
    },
    [chatHistoryItems, manager, plugin, loadChatHistory, runWithNotice]
  );

  // A bulk action reports once, with how many chats it changed and how many it could not, instead of a notice per chat.
  // https://github.com/logancyang/obsidian-copilot/issues/3553
  const deleteChats = useCallback(
    async (ids: readonly string[]) => {
      let deleted = 0;
      try {
        for (const id of ids) {
          try {
            await deleteChatAndBookmark(plugin.app, manager, id);
            deleted++;
          } catch (error) {
            logError("[AgentMode] delete chat failed", error);
          }
        }
        new Notice(formatChatsResultNotice("delete", deleted, ids.length - deleted));
      } finally {
        await loadChatHistory();
      }
    },
    [manager, plugin, loadChatHistory]
  );

  const setChatPinned = useCallback(
    async (id: string, pinned: boolean, pinnedAt?: number) => {
      // A dragged pin takes its new place in the frame it is dropped; waiting for the note write snaps it back first.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/811
      if (pinnedAt !== undefined) {
        setChatHistoryItems((items) =>
          items.map((item) => (item.id === id ? { ...item, pinnedAt } : item))
        );
      }
      try {
        await runWithNotice(
          pinned ? "pin chat" : "unpin chat",
          async () => {
            const chat = await manager.setChatPinned(id, pinned, pinnedAt);
            if (!isMountedRef.current) return;
            historyRequestRef.current++;
            // A reload right after the frontmatter write reads the metadata cache's previous pin state.
            // https://github.com/logancyang/obsidian-copilot/issues/3195
            setChatHistoryItems((items) =>
              items.map((item) =>
                item.id === id ? { ...item, id: chat.id, pinnedAt: chat.pinnedAt } : item
              )
            );
          },
          true
        );
      } catch {
        // A dropped pin whose write failed would keep an order that was never saved, and the next drag would build on it.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/811
        if (pinnedAt !== undefined) await loadChatHistory();
      }
    },
    [manager, loadChatHistory, runWithNotice]
  );

  const writeChatArchived = useCallback(
    async (id: string, archived: boolean, selectionConfirmed = false) => {
      let path = id;
      // A chat waiting for approval is still working. A finished unread reply needs no confirmation. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
      if (archived && hasActiveTask(manager, id)) {
        if (!selectionConfirmed && !(await confirmStopAndArchive(plugin.app))) return;
        // Closing an unsaved chat would lose its live messages. Stop before marking the note so the final save cannot undo Archive. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
        path = await manager.ensureChatNote(id);
        await manager.closeChatSession(id);
      }
      const chat = await manager.setChatArchived(path, archived);
      if (!isMountedRef.current) return;
      historyRequestRef.current++;
      // A reload right after the frontmatter write reads the metadata cache's previous archive state.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/805
      setChatHistoryItems((items) =>
        items.map((item) =>
          item.id === id || item.id === chat.id
            ? { ...item, id: chat.id, archivedAt: chat.archivedAt }
            : item
        )
      );
    },
    [manager, plugin]
  );

  const setChatArchived = useCallback(
    async (id: string, archived: boolean) => {
      await runWithNotice(
        archived ? "archive chat" : "unarchive chat",
        () => writeChatArchived(id, archived),
        true
      );
    },
    [runWithNotice, writeChatArchived]
  );

  const setActiveChatArchived = useCallback(
    async (archived: boolean) => {
      await runWithNotice(
        archived ? "archive chat" : "unarchive chat",
        async () => {
          const session = manager.getActiveSession();
          // Cancel must leave a running chat unsaved if it had no note. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
          const id = archived && session && manager.getSessionChatIds(session.internalId)[0];
          if (id && hasActiveTask(manager, id)) return writeChatArchived(id, true);
          // The archive flag lives in the chat's note, so archiving saves the chat first; an archived chat already has one.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/968
          const path = archived
            ? (await manager.saveActiveSession())?.path
            : session && manager.getSessionSourcePath(session.internalId);
          if (!path) throw new Error("The active chat has no saved note.");
          await writeChatArchived(path, archived);
        },
        true
      );
    },
    [manager, runWithNotice, writeChatArchived]
  );

  const archiveChats = useCallback(
    async (ids: readonly string[]) => {
      let archived = 0;
      for (const id of ids) {
        try {
          await writeChatArchived(id, true, true);
          archived++;
        } catch (error) {
          logError("[AgentMode] archive chat failed", error);
        }
      }
      new Notice(formatChatsResultNotice("archive", archived, ids.length - archived));
    },
    [writeChatArchived]
  );

  const openSourceFile = useCallback(
    async (id: string) => {
      await runWithNotice("open chat source", () => plugin.openChatSourceFile(id));
    },
    [plugin, runWithNotice]
  );

  // A row left on its native id after its note is saved would let Delete drop only the session entry and leave the note behind.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/699
  const replaceChatRowId = useCallback((id: string, notePath: string) => {
    if (notePath === id || !isMountedRef.current) return;
    setChatHistoryItems((items) =>
      items.map((item) => (item.id === id ? { ...item, id: notePath } : item))
    );
  }, []);

  const copyChatLink = useCallback(
    (id: string) =>
      plugin.copyChatLink(async () => {
        const notePath = await manager.ensureChatNote(id);
        replaceChatRowId(id, notePath);
        return notePath;
      }),
    [manager, plugin, replaceChatRowId]
  );

  const getChatBookmarkState = useCallback(
    async (id: string): Promise<ChatBookmarkState> => {
      const state = await runWithNotice("read bookmarks", async () => {
        const bookmarks = getUrlBookmarks(plugin.app);
        // A turned-off Bookmarks plugin still shows the item, so users can find the feature and how to enable it.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/694
        if (!bookmarks) return isBookmarksPluginDisabled(plugin.app) ? "off" : "unavailable";
        const link = await getChatLink(plugin.app, id);
        return link && bookmarks.has(link) ? "bookmarked" : "not-bookmarked";
      });
      return state ?? "unavailable";
    },
    [plugin, runWithNotice]
  );

  const setChatBookmarked = useCallback(
    async (id: string, title: string, bookmarked: boolean) => {
      await runWithNotice(bookmarked ? "bookmark chat" : "remove bookmark", async () => {
        const bookmarks = getUrlBookmarks(plugin.app);
        if (!bookmarks) throw new Error("The Bookmarks core plugin is not enabled.");
        // A bookmark opens the chat through its link, which only a saved note has.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/694
        const notePath = bookmarked ? await manager.ensureChatNote(id) : id;
        const link = await getChatLink(plugin.app, notePath);
        if (!link) throw new Error(`No chat link for "${notePath}".`);
        if (bookmarked) {
          bookmarks.add(link, title);
          new Notice("Bookmarked.");
        } else {
          bookmarks.remove(link);
          new Notice("Removed from bookmarks.");
        }
        replaceChatRowId(id, notePath);
      });
    },
    [manager, plugin, runWithNotice, replaceChatRowId]
  );

  const setActiveChatBookmarked = useCallback(
    async (bookmarked: boolean) => {
      await runWithNotice(bookmarked ? "bookmark chat" : "remove bookmark", async () => {
        const session = manager.getActiveSession();
        const label = session?.getLabel();
        // A native session link only opens on this device: https://github.com/Brevilabs/obsidian-copilot-private/issues/601
        // Removal needs only the saved note, so a failed resave must not keep the bookmark.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/702
        const path = bookmarked
          ? (await manager.saveActiveSession())?.path
          : session && manager.getSessionSourcePath(session.internalId);
        const file = path ? plugin.app.vault.getAbstractFileByPath(path) : null;
        // A bookmark opens the chat through its note's link, so a chat that failed to save gets none.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/702
        if (!(file instanceof TFile)) throw new Error("The active chat has no saved note.");
        // A renamed tab keeps its title in the session label, which the note's topic and filename miss.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/702
        await setChatBookmarked(file.path, label ?? extractChatTitle(plugin.app, file), bookmarked);
      });
    },
    [manager, plugin, runWithNotice, setChatBookmarked]
  );

  const closeSession = useCallback(
    async (id: string) => {
      try {
        await manager.closeChatSession(id);
      } catch (error) {
        logError("[AgentMode] close chat session failed", error);
        new Notice(
          `Could not shut down chat: ${error instanceof Error ? error.message : "Try again."}`
        );
      }
    },
    [manager]
  );

  return {
    chatHistoryItems: visibleChatHistoryItems,
    historyLoaded,
    archivedChatItems,
    loadChatHistory,
    loadChat,
    updateChatTitle,
    deleteChat,
    deleteChats,
    setChatPinned,
    setChatArchived,
    setActiveChatArchived,
    archiveChats,
    openSourceFile,
    copyChatLink,
    getChatBookmarkState,
    setChatBookmarked,
    setActiveChatBookmarked,
    closeSession,
  };
}
