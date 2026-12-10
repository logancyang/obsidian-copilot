import { useAgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type CopilotPlugin from "@/main";
import { buildNativeChatId } from "@/utils/nativeChatId";
import { act, renderHook } from "@testing-library/react";
import { type App, Notice, TFile } from "obsidian";

const item = (id: string, backendId?: string): ChatHistoryItem =>
  ({ id, backendId }) as unknown as ChatHistoryItem;

function makeManager() {
  return {
    getChatHistoryItems: jest.fn(async () => [item("a"), item("b")]),
    updateChatTitle: jest.fn(async () => {}),
    deleteChatHistory: jest.fn(async () => {}),
    setChatPinned: jest.fn(async (id: string) => ({ id, pinnedAt: 5_000 })),
    setChatArchived: jest.fn(async (id: string) => ({ id, archivedAt: 7_000 })),
    ensureChatNote: jest.fn(async (id: string) => id),
    keepChatListed: jest.fn(async () => 9_000),
    saveActiveSession: jest.fn(async () => ({ path: "chats/saved.md" })),
    getActiveSession: jest.fn(() => null),
    getSessionSourcePath: jest.fn(() => "chats/saved.md"),
    getSessionChatIds: jest.fn(() => ["chats/saved.md", buildNativeChatId("opencode", "live")]),
  } as unknown as AgentSessionManager & {
    getChatHistoryItems: jest.Mock;
    updateChatTitle: jest.Mock;
    deleteChatHistory: jest.Mock;
    setChatPinned: jest.Mock;
    setChatArchived: jest.Mock;
    ensureChatNote: jest.Mock;
    keepChatListed: jest.Mock;
    saveActiveSession: jest.Mock;
    getActiveSession: jest.Mock;
    getSessionSourcePath: jest.Mock;
    getSessionChatIds: jest.Mock;
  };
}

const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";

const NATIVE_ID = buildNativeChatId("opencode", "s1");
const LINK_A = "obsidian://copilot-chat?vault=Notes&id=epoch%3A1000";
const LINK_SAVED = "obsidian://copilot-chat?vault=Notes&id=epoch%3A3000";

function makeBookmarks(urls: string[] = []) {
  const bookmarks = {
    items: urls.map((url) => ({ type: "url", url, title: url })) as Array<{
      type: string;
      url: string;
      title: string;
      ctime?: number;
    }>,
    addItem: jest.fn((item: { type: string; url: string; title: string }) => {
      bookmarks.items.push(item);
    }),
    removeItem: jest.fn((item: { type: string; url: string; title: string }) => {
      bookmarks.items.splice(bookmarks.items.indexOf(item), 1);
    }),
  };
  return bookmarks;
}

type VaultListener = (...args: unknown[]) => void;
const vaultListeners = new Map<string, Set<VaultListener>>();

function emitVault(event: "rename" | "delete", ...args: unknown[]) {
  for (const listener of vaultListeners.get(event) ?? []) listener(...args);
}

const metadataListeners = new Set<VaultListener>();

function emitMetadataChanged(path: string, frontmatter: Record<string, unknown>) {
  for (const listener of metadataListeners) listener({ path }, "", { frontmatter });
}

function makeBookmarkingPlugin(bookmarks: ReturnType<typeof makeBookmarks> | null) {
  const epochs: Record<string, number> = { "chats/agent__a.md": 1_000, "chats/saved.md": 3_000 };
  const app = {
    vault: {
      on: (event: string, listener: VaultListener) => {
        const listeners = vaultListeners.get(event) ?? new Set<VaultListener>();
        listeners.add(listener);
        vaultListeners.set(event, listeners);
        return { event, listener };
      },
      offref: (ref: { event: string; listener: VaultListener }) => {
        vaultListeners.get(ref.event)?.delete(ref.listener);
      },
      getName: () => "Notes",
      getAbstractFileByPath: (path: string) =>
        path in epochs ? new (TFile as unknown as new (path: string) => TFile)(path) : null,
    },
    metadataCache: {
      on: (_event: "changed", listener: VaultListener) => {
        metadataListeners.add(listener);
        return listener;
      },
      offref: (listener: VaultListener) => metadataListeners.delete(listener),
      getCache: (path: string) =>
        path in epochs ? { frontmatter: { epoch: epochs[path] } } : null,
      getFileCache: (file: TFile) =>
        file.path === "chats/saved.md" ? { frontmatter: { topic: "Saved chat" } } : null,
    },
    internalPlugins: {
      getEnabledPluginById: jest.fn((id: string) => (id === "bookmarks" ? bookmarks : null)),
      getPluginById: (id: string) => (id === "bookmarks" ? { enabled: bookmarks !== null } : null),
    },
  } as unknown as App;
  return { app } as unknown as CopilotPlugin;
}

const plugin = makeBookmarkingPlugin(null);

const renderControls = (manager: AgentSessionManager, scope?: string) =>
  renderHook(({ s }: { s?: string }) => useAgentHistoryControls(manager, plugin, s), {
    initialProps: { s: scope },
  });

describe("useAgentHistoryControls", () => {
  beforeEach(() => (Notice as unknown as jest.Mock).mockClear());

  describe("useAgentHistoryControls()", () => {
    it("loads the history of every chat when no scope is given", async () => {
      const manager = makeManager() as AgentSessionManager & { getChatHistoryItems: jest.Mock };
      const { result } = renderControls(manager);

      await act(async () => {
        await result.current.loadChatHistory();
      });

      expect(manager.getChatHistoryItems).toHaveBeenCalledWith(undefined);
      expect(result.current.chatHistoryItems).toHaveLength(2);
    });

    it("reloads when a listed chat's note is renamed or deleted in the vault, and not for other files, for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = makeManager() as AgentSessionManager & { getChatHistoryItems: jest.Mock };
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });
      manager.getChatHistoryItems.mockClear();

      await act(async () => {
        emitVault("rename", { path: "notes/other.md" }, "notes/elsewhere.md");
        emitVault("delete", { path: "notes/other.md" });
      });
      expect(manager.getChatHistoryItems).not.toHaveBeenCalled();

      await act(async () => {
        emitVault("rename", { path: "chats/renamed.md" }, "a");
      });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);

      await act(async () => {
        emitVault("delete", { path: "b" });
      });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(2);
    });

    it("reloads when a listed chat's note gains or loses its archive mark outside the list, as deleting the chat's agent archives it, and not for other note changes (https://github.com/Brevilabs/obsidian-copilot-private/issues/940)", async () => {
      const manager = makeManager() as AgentSessionManager & { getChatHistoryItems: jest.Mock };
      manager.getChatHistoryItems.mockResolvedValue([item("a"), { ...item("b"), archivedAt: 5 }]);
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });
      manager.getChatHistoryItems.mockClear();

      await act(async () => {
        emitMetadataChanged("a", { topic: "Renamed" });
        emitMetadataChanged("b", { archivedAt: 5 });
        emitMetadataChanged("notes/other.md", { archivedAt: 9 });
      });
      expect(manager.getChatHistoryItems).not.toHaveBeenCalled();

      await act(async () => {
        emitMetadataChanged("a", { archivedAt: 9 });
      });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);

      await act(async () => {
        emitMetadataChanged("b", {});
      });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(2);
    });

    it("loads only the chats of the given project scope", async () => {
      const manager = makeManager() as AgentSessionManager & { getChatHistoryItems: jest.Mock };
      const { result } = renderControls(manager, "project-1");

      await act(async () => {
        await result.current.loadChatHistory();
      });

      expect(manager.getChatHistoryItems).toHaveBeenCalledWith("project-1");
    });

    it("hides the previous scope's chats after a scope change until the new scope's load lands", async () => {
      const manager = makeManager() as AgentSessionManager & { getChatHistoryItems: jest.Mock };
      const { result, rerender } = renderControls(manager, "project-1");

      await act(async () => {
        await result.current.loadChatHistory();
      });
      expect(result.current.chatHistoryItems).toHaveLength(2);

      rerender({ s: "project-2" });
      expect(result.current.chatHistoryItems).toHaveLength(0);

      await act(async () => {
        await result.current.loadChatHistory();
      });
      expect(manager.getChatHistoryItems).toHaveBeenLastCalledWith("project-2");
      expect(result.current.chatHistoryItems).toHaveLength(2);
    });

    it("tells a scope whose history has not loaded yet apart from one with no chats, so the home can wait instead of showing an empty layout first (https://github.com/Brevilabs/obsidian-copilot-private/issues/1134)", async () => {
      const manager = makeManager() as AgentSessionManager & { getChatHistoryItems: jest.Mock };
      manager.getChatHistoryItems.mockResolvedValue([]);
      const { result, rerender } = renderControls(manager, "project-1");
      expect(result.current.historyLoaded).toBe(false);

      await act(async () => {
        await result.current.loadChatHistory();
      });
      expect(result.current.historyLoaded).toBe(true);
      expect(result.current.chatHistoryItems).toHaveLength(0);

      rerender({ s: "project-2" });
      expect(result.current.historyLoaded).toBe(false);
      await act(async () => {
        await result.current.loadChatHistory();
      });
      expect(result.current.historyLoaded).toBe(true);
    });

    it("ignores a load that resolves after its scope was replaced by another scope", async () => {
      const resolvers: Record<string, (items: ChatHistoryItem[]) => void> = {};
      const manager = {
        getChatHistoryItems: jest.fn(
          (s?: string) =>
            new Promise<ChatHistoryItem[]>((resolve) => {
              resolvers[s ?? GLOBAL_SCOPE] = resolve;
            })
        ),
        updateChatTitle: jest.fn(async () => {}),
        deleteChatHistory: jest.fn(async () => {}),
      } as unknown as AgentSessionManager & { getChatHistoryItems: jest.Mock };

      const { result, rerender } = renderControls(manager, "project-1");

      let loadA!: Promise<void>;
      act(() => {
        loadA = result.current.loadChatHistory();
      });

      rerender({ s: "project-2" });
      let loadB!: Promise<void>;
      act(() => {
        loadB = result.current.loadChatHistory();
      });

      await act(async () => {
        resolvers["project-2"]([item("b1"), item("b2")]);
        await loadB;
      });
      expect(result.current.chatHistoryItems).toHaveLength(2);

      await act(async () => {
        resolvers["project-1"]([item("a1")]);
        await loadA;
      });
      expect(result.current.chatHistoryItems).toHaveLength(2);
    });

    it("deletes the chat and reloads the history of the same scope", async () => {
      const manager = makeManager() as AgentSessionManager & {
        getChatHistoryItems: jest.Mock;
        deleteChatHistory: jest.Mock;
      };
      const { result } = renderControls(manager, "project-1");

      await act(async () => {
        await result.current.deleteChat("a");
      });

      expect(manager.deleteChatHistory).toHaveBeenCalledWith("a");
      expect(manager.getChatHistoryItems).toHaveBeenCalledWith("project-1");
    });

    it.each([["claude", "Claude Code"]])(
      "shows one notice saying %s may keep its own copy after a successful delete",
      async (backendId, agent) => {
        const manager = makeManager();
        manager.getChatHistoryItems.mockResolvedValue([item("a", backendId)]);
        const { result } = renderControls(manager);
        await act(async () => {
          await result.current.loadChatHistory();
        });
        (Notice as unknown as jest.Mock).mockClear();

        await act(async () => {
          await result.current.deleteChat("a");
        });

        expect(Notice).toHaveBeenCalledTimes(1);
        expect(Notice).toHaveBeenCalledWith(
          `Chat deleted from Copilot. ${agent} may keep its own copy.`
        );
      }
    );

    it("shows the failure notice, reloads the history, and rejects when Copilot's own delete fails", async () => {
      const manager = makeManager() as AgentSessionManager & {
        getChatHistoryItems: jest.Mock;
        deleteChatHistory: jest.Mock;
      };
      manager.deleteChatHistory.mockRejectedValue(
        new Error("Copilot could not delete: chat file (locked).")
      );
      const { result } = renderControls(manager);
      (Notice as unknown as jest.Mock).mockClear();

      await act(async () => {
        await expect(result.current.deleteChat("a")).rejects.toThrow("chat file (locked)");
      });

      expect(Notice).toHaveBeenCalledTimes(1);
      expect(Notice).toHaveBeenCalledWith("Failed to delete chat.");
      expect(manager.getChatHistoryItems).toHaveBeenCalled();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3195 pins a chat on its row right away instead of reloading history the metadata cache has not caught up with", async () => {
      const manager = makeManager();
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("a", true);
      });

      expect(manager.setChatPinned).toHaveBeenCalledWith("a", true, undefined);
      expect(result.current.chatHistoryItems).toEqual([{ id: "a", pinnedAt: 5_000 }, item("b")]);
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3195 keeps a pin when a history load that started before it resolves afterward", async () => {
      const manager = makeManager();
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });
      let resolveStaleLoad!: (items: ChatHistoryItem[]) => void;
      manager.getChatHistoryItems.mockImplementationOnce(
        () => new Promise<ChatHistoryItem[]>((resolve) => (resolveStaleLoad = resolve))
      );
      let staleLoad!: Promise<void>;
      act(() => {
        staleLoad = result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("a", true);
      });
      await act(async () => {
        resolveStaleLoad([item("a"), item("b")]);
        await staleLoad;
      });

      expect(result.current.chatHistoryItems).toEqual([{ id: "a", pinnedAt: 5_000 }, item("b")]);
    });

    it("shows only the latest history load when an earlier load resolves after it", async () => {
      const manager = makeManager();
      const resolvers: Array<(items: ChatHistoryItem[]) => void> = [];
      manager.getChatHistoryItems.mockImplementation(
        () => new Promise<ChatHistoryItem[]>((resolve) => resolvers.push(resolve))
      );
      const { result } = renderControls(manager);
      let firstLoad!: Promise<void>;
      let secondLoad!: Promise<void>;
      act(() => {
        firstLoad = result.current.loadChatHistory();
        secondLoad = result.current.loadChatHistory();
      });

      await act(async () => {
        resolvers[1]([item("new")]);
        await secondLoad;
      });
      await act(async () => {
        resolvers[0]([item("old")]);
        await firstLoad;
      });

      expect(result.current.chatHistoryItems).toEqual([item("new")]);
    });

    it("re-pins a chat at the given pin time and moves its row before the note write finishes for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", async () => {
      const manager = makeManager();
      let finishWrite!: () => void;
      manager.setChatPinned.mockImplementation(
        (id: string, _pinned: boolean, pinnedAt: number) =>
          new Promise((resolve) => (finishWrite = () => resolve({ id, pinnedAt })))
      );
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      let write!: Promise<void>;
      act(() => {
        write = result.current.setChatPinned("a", true, 2_500);
      });

      expect(manager.setChatPinned).toHaveBeenCalledWith("a", true, 2_500);
      expect(result.current.chatHistoryItems).toEqual([{ id: "a", pinnedAt: 2_500 }, item("b")]);
      await act(async () => {
        finishWrite();
        await write;
      });
      expect(result.current.chatHistoryItems).toEqual([{ id: "a", pinnedAt: 2_500 }, item("b")]);
    });

    it("puts a dragged pin back where the notes say when saving its new pin time fails, for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([
        { id: "a", pinnedAt: 3_000 },
        { id: "b", pinnedAt: 2_000 },
      ]);
      manager.setChatPinned.mockRejectedValue(new Error("vault is read-only"));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("a", true, 1_500);
      });

      expect(Notice).toHaveBeenCalledWith("Failed to pin chat.");
      expect(result.current.chatHistoryItems).toEqual([
        { id: "a", pinnedAt: 3_000 },
        { id: "b", pinnedAt: 2_000 },
      ]);
    });

    it("unpins a chat on its row right away", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: "a", pinnedAt: 5_000 }]);
      manager.setChatPinned.mockImplementation(async (id: string) => ({ id, pinnedAt: undefined }));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("a", false);
      });

      expect(result.current.chatHistoryItems).toEqual([{ id: "a", pinnedAt: undefined }]);
    });

    it(`keeps an unpinned chat listed from the time unpinning returns, on its row right away (${ISSUE_1135})`, async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: "a", pinnedAt: 5_000 }]);
      manager.setChatPinned.mockImplementation(async (id: string) => ({
        id,
        pinnedAt: undefined,
        keptFrom: 9_000,
      }));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("a", false);
      });

      expect(result.current.chatHistoryItems).toEqual([
        { id: "a", pinnedAt: undefined, keptFrom: 9_000 },
      ]);
    });

    it("replaces a pinned chat that had no note with the note it was saved as", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: "native:opencode:s1" }]);
      manager.setChatPinned.mockResolvedValue({ id: "chats/agent__s1.md", pinnedAt: 5_000 });
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("native:opencode:s1", true);
      });

      expect(result.current.chatHistoryItems).toEqual([
        { id: "chats/agent__s1.md", pinnedAt: 5_000 },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 moves an archived chat from the chat list to the archived list right away, without reloading history the metadata cache has not caught up with", async () => {
      const manager = makeManager();
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatArchived("a", true);
      });

      expect(manager.setChatArchived).toHaveBeenCalledWith("a", true);
      expect(result.current.chatHistoryItems).toEqual([item("b")]);
      expect(result.current.archivedChatItems).toEqual([{ id: "a", archivedAt: 7_000 }]);
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 hides a pinned chat from the chat list once it is archived", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: "a", pinnedAt: 5_000 }, item("b")]);
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatArchived("a", true);
      });

      expect(result.current.chatHistoryItems).toEqual([item("b")]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 keeps chats the history already marks archived out of the chat list and in the archived list", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([item("a"), { id: "old", archivedAt: 3_000 }]);
      const { result } = renderControls(manager);

      await act(async () => {
        await result.current.loadChatHistory();
      });

      expect(result.current.chatHistoryItems).toEqual([item("a")]);
      expect(result.current.archivedChatItems).toEqual([{ id: "old", archivedAt: 3_000 }]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 returns an archived chat to the chat list when it is unarchived", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: "old", archivedAt: 3_000 }]);
      manager.setChatArchived.mockImplementation(async (id: string) => ({
        id,
        archivedAt: undefined,
      }));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatArchived("old", false);
      });

      expect(result.current.chatHistoryItems).toEqual([{ id: "old", archivedAt: undefined }]);
      expect(result.current.archivedChatItems).toEqual([]);
    });

    it(`keeps an unarchived chat listed from the time Unarchive returns, on its row right away (${ISSUE_1135})`, async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: "quiet", lastReplyAt: 1_000 }]);
      manager.setChatArchived.mockImplementation(async (id: string) => ({
        id,
        archivedAt: undefined,
        keptFrom: 9_000,
      }));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatArchived("quiet", false);
      });

      expect(result.current.chatHistoryItems).toEqual([
        { id: "quiet", lastReplyAt: 1_000, archivedAt: undefined, keptFrom: 9_000 },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 returns the same empty lists on every render while no chat is archived or listed", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([]);
      const { result, rerender } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });
      const { chatHistoryItems, archivedChatItems } = result.current;

      rerender({ s: undefined });

      expect(result.current.chatHistoryItems).toBe(chatHistoryItems);
      expect(result.current.archivedChatItems).toBe(archivedChatItems);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 shows a notice and leaves every row as it was when archiving fails", async () => {
      const manager = makeManager();
      manager.setChatArchived.mockRejectedValue(new Error("Chat note not found"));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });
      (Notice as unknown as jest.Mock).mockClear();

      await act(async () => {
        await expect(result.current.setChatArchived("a", true)).rejects.toThrow(
          "Chat note not found"
        );
      });

      expect(Notice).toHaveBeenCalledWith("Failed to archive chat.");
      expect(result.current.chatHistoryItems).toEqual([item("a"), item("b")]);
    });

    it("shows a notice and leaves every row as it was when pinning fails", async () => {
      const manager = makeManager();
      manager.setChatPinned.mockRejectedValue(new Error("backend is not installed"));
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatPinned("a", true);
      });

      expect(Notice).toHaveBeenCalledWith("Failed to pin chat.");
      expect(result.current.chatHistoryItems).toEqual([item("a"), item("b")]);
    });

    it("removes the deleted chat's bookmark from the Bookmarks pane", async () => {
      const bookmarks = makeBookmarks([LINK_A, LINK_SAVED]);
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.deleteChat("chats/agent__a.md");
      });

      expect(bookmarks.items.map((entry) => entry.url)).toEqual([LINK_SAVED]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 still deletes the chat and reloads history when removing its bookmark throws", async () => {
      const plugin = makeBookmarkingPlugin(makeBookmarks([LINK_A]));
      (
        plugin.app as unknown as { internalPlugins: { getEnabledPluginById: jest.Mock } }
      ).internalPlugins.getEnabledPluginById.mockImplementation(() => {
        throw new Error("internal plugin API changed");
      });
      const manager = makeManager();
      const { result } = renderHook(() => useAgentHistoryControls(manager, plugin));

      await act(async () => {
        await result.current.deleteChat("chats/agent__a.md");
      });

      expect(manager.deleteChatHistory).toHaveBeenCalledWith("chats/agent__a.md");
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
      expect(Notice).toHaveBeenCalledWith("Failed to remove chat bookmark.");
      expect(Notice).not.toHaveBeenCalledWith("Failed to delete chat.");
    });

    it("keeps the chat's bookmark when deleting the chat fails", async () => {
      const bookmarks = makeBookmarks([LINK_A]);
      const manager = makeManager();
      manager.deleteChatHistory.mockRejectedValue(new Error("file is locked"));
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await expect(result.current.deleteChat("chats/agent__a.md")).rejects.toThrow();
      });

      expect(bookmarks.items.map((entry) => entry.url)).toEqual([LINK_A]);
    });

    it("reports a saved chat as bookmarked when the Bookmarks pane holds its chat link", async () => {
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(makeBookmarks([LINK_A])))
      );

      await expect(result.current.getChatBookmarkState("chats/agent__a.md")).resolves.toBe(
        "bookmarked"
      );
    });

    it("reports a saved chat as not bookmarked when no bookmark holds its chat link", async () => {
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(makeBookmarks([LINK_SAVED])))
      );

      await expect(result.current.getChatBookmarkState("chats/agent__a.md")).resolves.toBe(
        "not-bookmarked"
      );
    });

    it("reports a chat with no saved note as not bookmarked, since it has no chat link yet", async () => {
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(makeBookmarks()))
      );

      await expect(result.current.getChatBookmarkState(NATIVE_ID)).resolves.toBe("not-bookmarked");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 reports bookmarks as off when the Bookmarks core plugin is turned off", async () => {
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(null))
      );

      await expect(result.current.getChatBookmarkState("chats/agent__a.md")).resolves.toBe("off");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 reports bookmarks as unavailable when the enabled Bookmarks plugin no longer has the expected shape", async () => {
      const { result } = renderHook(() =>
        useAgentHistoryControls(
          makeManager(),
          makeBookmarkingPlugin({} as ReturnType<typeof makeBookmarks>)
        )
      );

      await expect(result.current.getChatBookmarkState("chats/agent__a.md")).resolves.toBe(
        "unavailable"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 reports bookmarks as unavailable and shows a notice when reading Obsidian's bookmarks throws", async () => {
      const plugin = makeBookmarkingPlugin(makeBookmarks());
      (
        plugin.app as unknown as { internalPlugins: { getEnabledPluginById: jest.Mock } }
      ).internalPlugins.getEnabledPluginById.mockImplementation(() => {
        throw new Error("internal plugin API changed");
      });
      const { result } = renderHook(() => useAgentHistoryControls(makeManager(), plugin));

      await expect(result.current.getChatBookmarkState("chats/agent__a.md")).resolves.toBe(
        "unavailable"
      );
      expect(Notice).toHaveBeenCalledWith("Failed to read bookmarks.");
    });

    it("bookmarks a saved chat under the given title at its chat link and confirms with a notice", async () => {
      const bookmarks = makeBookmarks();
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setChatBookmarked("chats/agent__a.md", "Plan the launch", true);
      });

      expect(bookmarks.items).toEqual([
        expect.objectContaining({ type: "url", url: LINK_A, title: "Plan the launch" }),
      ]);
      expect(Notice).toHaveBeenCalledWith("Bookmarked.");
    });

    it("removes a saved chat's bookmark, confirms with a notice, and writes nothing to the chat's note", async () => {
      const bookmarks = makeBookmarks([LINK_A]);
      const manager = makeManager();
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setChatBookmarked("chats/agent__a.md", "Plan the launch", false);
      });

      expect(bookmarks.items).toEqual([]);
      expect(Notice).toHaveBeenCalledWith("Removed from bookmarks.");
      expect(manager.keepChatListed).not.toHaveBeenCalled();
    });

    it(`keeps a chat listed from the moment its bookmark is removed on the new home, before the bookmark goes, so it never shows as aged in between (${ISSUE_1135})`, async () => {
      const bookmarks = makeBookmarks([LINK_A]);
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([item("chats/agent__a.md"), item("b")]);
      const bookmarksWhenKept: string[][] = [];
      manager.keepChatListed.mockImplementation(async () => {
        bookmarksWhenKept.push(bookmarks.items.map((entry) => entry.url));
        return 9_000;
      });
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks), undefined, {
          keepChatOnBookmarkRemoval: true,
        })
      );
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatBookmarked("chats/agent__a.md", "Plan the launch", false);
      });

      expect(manager.keepChatListed).toHaveBeenCalledWith("chats/agent__a.md");
      expect(bookmarksWhenKept).toEqual([[LINK_A]]);
      expect(bookmarks.items).toEqual([]);
      expect(result.current.chatHistoryItems[0]).toEqual(
        expect.objectContaining({ id: "chats/agent__a.md", keptFrom: 9_000 })
      );
      expect(result.current.chatHistoryItems[1]).toEqual(item("b"));
    });

    it(`keeps the bookmark and shows a notice when the new home cannot keep the chat listed (${ISSUE_1135})`, async () => {
      const bookmarks = makeBookmarks([LINK_A]);
      const manager = makeManager();
      manager.keepChatListed.mockRejectedValue(new Error("Chat note not found"));
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks), undefined, {
          keepChatOnBookmarkRemoval: true,
        })
      );

      await act(async () => {
        await result.current.setChatBookmarked("chats/agent__a.md", "Plan the launch", false);
      });

      expect(bookmarks.items.map((entry) => entry.url)).toEqual([LINK_A]);
      expect(Notice).toHaveBeenCalledWith("Failed to remove bookmark.");
    });

    it(`adds a bookmark on the new home without keeping the chat listed, since a bookmarked chat stays anyway (${ISSUE_1135})`, async () => {
      const manager = makeManager();
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(makeBookmarks()), undefined, {
          keepChatOnBookmarkRemoval: true,
        })
      );

      await act(async () => {
        await result.current.setChatBookmarked("chats/agent__a.md", "Plan the launch", true);
      });

      expect(manager.keepChatListed).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 saves a chat with no note before bookmarking the new note's link and shows the row as that note", async () => {
      const bookmarks = makeBookmarks();
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: NATIVE_ID }]);
      manager.ensureChatNote.mockResolvedValue("chats/saved.md");
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setChatBookmarked(NATIVE_ID, "Unsaved chat", true);
      });

      expect(manager.ensureChatNote).toHaveBeenCalledWith(NATIVE_ID);
      expect(bookmarks.items.map((entry) => entry.url)).toEqual([LINK_SAVED]);
      expect(result.current.chatHistoryItems).toEqual([{ id: "chats/saved.md" }]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 adds no bookmark and shows a notice when a chat with no note cannot be saved", async () => {
      const bookmarks = makeBookmarks();
      const manager = makeManager();
      manager.ensureChatNote.mockRejectedValue(new Error("backend is not installed"));
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setChatBookmarked(NATIVE_ID, "Unsaved chat", true);
      });

      expect(bookmarks.addItem).not.toHaveBeenCalled();
      expect(Notice).toHaveBeenCalledWith("Failed to bookmark chat.");
    });

    it("saves the open chat and bookmarks its note's link under the note's title when the session has no label", async () => {
      const bookmarks = makeBookmarks();
      const manager = makeManager();
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setActiveChatBookmarked(true);
      });

      expect(manager.saveActiveSession).toHaveBeenCalledTimes(1);
      expect(bookmarks.items).toEqual([
        expect.objectContaining({ type: "url", url: LINK_SAVED, title: "Saved chat" }),
      ]);
      expect(Notice).toHaveBeenCalledWith("Bookmarked.");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/702 titles the open chat's bookmark with its session label, such as a renamed tab, over the note's title", async () => {
      const bookmarks = makeBookmarks();
      const manager = makeManager();
      manager.getActiveSession.mockReturnValue({ getLabel: () => "Renamed chat" });
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setActiveChatBookmarked(true);
      });

      expect(bookmarks.items).toEqual([
        expect.objectContaining({ url: LINK_SAVED, title: "Renamed chat" }),
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/702 removes the open chat's bookmark through its saved note without resaving the chat", async () => {
      const bookmarks = makeBookmarks([LINK_SAVED]);
      const manager = makeManager();
      manager.getActiveSession.mockReturnValue({ internalId: "live-1", getLabel: () => undefined });
      manager.saveActiveSession.mockRejectedValue(new Error("read-only"));
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setActiveChatBookmarked(false);
      });

      expect(manager.getSessionSourcePath).toHaveBeenCalledWith("live-1");
      expect(manager.saveActiveSession).not.toHaveBeenCalled();
      expect(bookmarks.items).toEqual([]);
      expect(Notice).toHaveBeenCalledWith("Removed from bookmarks.");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/702 adds no bookmark and shows a notice when the open chat cannot be saved", async () => {
      const bookmarks = makeBookmarks();
      const manager = makeManager();
      manager.saveActiveSession.mockResolvedValue(null);
      const { result } = renderHook(() =>
        useAgentHistoryControls(manager, makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.setActiveChatBookmarked(true);
      });

      expect(bookmarks.addItem).not.toHaveBeenCalled();
      expect(Notice).toHaveBeenCalledWith("Failed to bookmark chat.");
    });

    it("copies the link of the saved chat note the chat id points to", async () => {
      let linkedNotePath: string | undefined;
      const copyChatLink = jest.fn(async (resolveNotePath: () => Promise<string>) => {
        linkedNotePath = await resolveNotePath();
      });
      const linkingPlugin = { app: plugin.app, copyChatLink } as unknown as CopilotPlugin;
      const { result } = renderHook(() => useAgentHistoryControls(makeManager(), linkingPlugin));

      await act(async () => {
        await result.current.copyChatLink("chats/agent__a.md");
      });

      expect(copyChatLink).toHaveBeenCalledTimes(1);
      expect(linkedNotePath).toBe("chats/agent__a.md");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/699 saves a chat with no note before copying its link and shows the row as that note", async () => {
      let linkedNotePath: string | undefined;
      const copyChatLink = jest.fn(async (resolveNotePath: () => Promise<string>) => {
        linkedNotePath = await resolveNotePath();
      });
      const linkingPlugin = { app: plugin.app, copyChatLink } as unknown as CopilotPlugin;
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([{ id: NATIVE_ID }]);
      manager.ensureChatNote.mockResolvedValue("chats/saved.md");
      const { result } = renderHook(() => useAgentHistoryControls(manager, linkingPlugin));
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.copyChatLink(NATIVE_ID);
      });

      expect(manager.ensureChatNote).toHaveBeenCalledWith(NATIVE_ID);
      expect(linkedNotePath).toBe("chats/saved.md");
      expect(result.current.chatHistoryItems).toEqual([{ id: "chats/saved.md" }]);
    });
  });

  describe("deleteChats()", () => {
    it("https://github.com/logancyang/obsidian-copilot/issues/3553 deletes every given chat, shows one notice with the count, and reloads the history once", async () => {
      const manager = makeManager();
      const { result } = renderControls(manager, "project-1");

      await act(async () => {
        await result.current.deleteChats(["a", "b"]);
      });

      expect(manager.deleteChatHistory.mock.calls).toEqual([["a"], ["b"]]);
      expect(Notice).toHaveBeenCalledTimes(1);
      expect(Notice).toHaveBeenCalledWith("2 chats deleted from Copilot.");
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
      expect(manager.getChatHistoryItems).toHaveBeenCalledWith("project-1");
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3553 keeps deleting the rest when one chat fails, and reports what was and was not deleted in one notice", async () => {
      const manager = makeManager();
      manager.deleteChatHistory.mockImplementation(async (id: string) => {
        if (id === "a") throw new Error("file is locked");
      });
      const { result } = renderControls(manager);

      await act(async () => {
        await result.current.deleteChats(["a", "b"]);
      });

      expect(manager.deleteChatHistory).toHaveBeenCalledWith("b");
      expect((Notice as unknown as jest.Mock).mock.calls).toEqual([
        ["1 chat deleted from Copilot. 1 chat could not be deleted."],
      ]);
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3553 reports in one notice when no chat could be deleted", async () => {
      const manager = makeManager();
      manager.deleteChatHistory.mockRejectedValue(new Error("file is locked"));
      const { result } = renderControls(manager);

      await act(async () => {
        await result.current.deleteChats(["a", "b"]);
      });

      expect((Notice as unknown as jest.Mock).mock.calls).toEqual([
        ["2 chats could not be deleted."],
      ]);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3553 shows only the one result notice when removing the deleted chats' bookmarks throws", async () => {
      const plugin = makeBookmarkingPlugin(makeBookmarks([LINK_A, LINK_SAVED]));
      (
        plugin.app as unknown as { internalPlugins: { getEnabledPluginById: jest.Mock } }
      ).internalPlugins.getEnabledPluginById.mockImplementation(() => {
        throw new Error("internal plugin API changed");
      });
      const { result } = renderHook(() => useAgentHistoryControls(makeManager(), plugin));

      await act(async () => {
        await result.current.deleteChats(["chats/agent__a.md", "chats/saved.md"]);
      });

      expect((Notice as unknown as jest.Mock).mock.calls).toEqual([
        ["2 chats deleted from Copilot."],
      ]);
    });

    it("removes the bookmark of every deleted chat", async () => {
      const bookmarks = makeBookmarks([LINK_A, LINK_SAVED]);
      const { result } = renderHook(() =>
        useAgentHistoryControls(makeManager(), makeBookmarkingPlugin(bookmarks))
      );

      await act(async () => {
        await result.current.deleteChats(["chats/agent__a.md", "chats/saved.md"]);
      });

      expect(bookmarks.items.map((entry) => entry.url)).toEqual([]);
    });
  });

  describe("setActiveChatArchived()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/968 saves the open chat and moves its note's row from the chat list to the archived list", async () => {
      const manager = makeManager();
      manager.getChatHistoryItems.mockResolvedValue([item("chats/saved.md"), item("b")]);
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.setActiveChatArchived(true);
      });

      expect(manager.saveActiveSession).toHaveBeenCalledTimes(1);
      expect(manager.setChatArchived).toHaveBeenCalledWith("chats/saved.md", true);
      expect(result.current.chatHistoryItems).toEqual([item("b")]);
      expect(result.current.archivedChatItems).toEqual([
        { id: "chats/saved.md", archivedAt: 7_000 },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/968 unarchives the open chat through its saved note without resaving the chat", async () => {
      const manager = makeManager();
      manager.getActiveSession.mockReturnValue({ internalId: "live-1" });
      manager.setChatArchived.mockImplementation(async (id: string) => ({
        id,
        archivedAt: undefined,
      }));
      const { result } = renderControls(manager);

      await act(async () => {
        await result.current.setActiveChatArchived(false);
      });

      expect(manager.getSessionChatIds).toHaveBeenCalledWith("live-1");
      expect(manager.saveActiveSession).not.toHaveBeenCalled();
      expect(manager.setChatArchived).toHaveBeenCalledWith("chats/saved.md", false);
    });

    it(`unarchives an open chat with no note, archived for its age, through its agent session without saving it as a note (${ISSUE_1135})`, async () => {
      const manager = makeManager();
      manager.getActiveSession.mockReturnValue({ internalId: "live-1" });
      manager.getSessionChatIds.mockReturnValue([NATIVE_ID]);
      manager.setChatArchived.mockImplementation(async (id: string) => ({ id, keptFrom: 9_000 }));
      const { result } = renderControls(manager);

      await act(async () => {
        await result.current.setActiveChatArchived(false);
      });

      expect(manager.saveActiveSession).not.toHaveBeenCalled();
      expect(manager.setChatArchived).toHaveBeenCalledWith(NATIVE_ID, false);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/968 archives nothing, shows a notice, and rejects when the open chat cannot be saved", async () => {
      const manager = makeManager();
      manager.saveActiveSession.mockResolvedValue(null);
      const { result } = renderControls(manager);
      (Notice as unknown as jest.Mock).mockClear();

      await act(async () => {
        await expect(result.current.setActiveChatArchived(true)).rejects.toThrow(
          "The active chat has no saved note."
        );
      });

      expect(manager.setChatArchived).not.toHaveBeenCalled();
      expect(Notice).toHaveBeenCalledWith("Failed to archive chat.");
    });
  });

  describe("archiveChats()", () => {
    it("https://github.com/logancyang/obsidian-copilot/issues/3553 moves every given chat from the chat list to the archived list and says how many in one notice", async () => {
      const manager = makeManager();
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.archiveChats(["a", "b"]);
      });

      expect(result.current.chatHistoryItems).toEqual([]);
      expect(result.current.archivedChatItems.map((chat) => chat.id)).toEqual(["a", "b"]);
      expect((Notice as unknown as jest.Mock).mock.calls).toEqual([["2 chats archived."]]);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3553 keeps archiving the rest when one chat fails, and reports what was and was not archived in one notice", async () => {
      const manager = makeManager();
      manager.setChatArchived.mockImplementation(async (id: string) => {
        if (id === "a") throw new Error("Chat note not found");
        return { id, archivedAt: 7_000 };
      });
      const { result } = renderControls(manager);
      await act(async () => {
        await result.current.loadChatHistory();
      });

      await act(async () => {
        await result.current.archiveChats(["a", "b"]);
      });

      expect((Notice as unknown as jest.Mock).mock.calls).toEqual([
        ["1 chat archived. 1 chat could not be archived."],
      ]);
      expect(result.current.chatHistoryItems).toEqual([item("a")]);
      expect(result.current.archivedChatItems.map((chat) => chat.id)).toEqual(["b"]);
    });
  });

  describe("closeSession()", () => {
    it("shuts down the chat with the given id", async () => {
      const manager = Object.assign(makeManager(), {
        closeChatSession: jest.fn(async () => {}),
      });
      const { result } = renderControls(manager);
      (Notice as unknown as jest.Mock).mockClear();

      await act(async () => {
        await result.current.closeSession("live-1");
      });

      expect(manager.closeChatSession).toHaveBeenCalledWith("live-1");
      expect(Notice).not.toHaveBeenCalled();
    });

    it("resolves and shows the failure's message in a notice when the chat cannot be shut down", async () => {
      const manager = Object.assign(makeManager(), {
        closeChatSession: jest.fn(async () => {
          throw new Error("agent is busy");
        }),
      });
      const { result } = renderControls(manager);
      (Notice as unknown as jest.Mock).mockClear();

      await act(async () => {
        await expect(result.current.closeSession("live-1")).resolves.toBeUndefined();
      });

      expect(Notice).toHaveBeenCalledWith("Could not shut down chat: agent is busy");
    });
  });
});
