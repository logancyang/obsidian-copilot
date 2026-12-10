import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { CustomAgent, CustomAgentStore } from "@/agents/CustomAgentStore";
import { setCustomAgentsAccess } from "@/agents/testing/customAgentsAccess";
import { fakeAgentStore } from "@/agents/ui/testing/fakeAgentStore";
import { SessionsSidebar } from "@/agentMode/navigator/ui/SessionsSidebar";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { logError } from "@/logger";
import type CopilotPlugin from "@/main";
import * as projectsState from "@/projects/state";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { dragByKeyboard, stackRowsVertically } from "@/agentMode/navigator/ui/testing/keyboardDrag";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { ArchivedChatsModal } from "@/agentMode/ui/ArchivedChatsModal";
import type { ProjectFileRecord } from "@/projects/type";
import { resetSettings } from "@/settings/model";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AppContext } from "@/context";
import { type App, Notice } from "obsidian";
import React from "react";

jest.mock("@/logger");
jest.mock("@/entitlement");
jest.mock("@/projects/ProjectFileManager", () => ({
  ProjectFileManager: { getInstance: jest.fn() },
}));
const mockDeleteConfirmations: (() => Promise<void> | void)[] = [];
jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: jest.fn().mockImplementation((_app, onConfirm) => {
    mockDeleteConfirmations.push(onConfirm);
    return { open: jest.fn() };
  }),
}));
jest.mock("@/agentMode/ui/ArchivedChatsModal", () => ({
  ...jest.requireActual("@/agentMode/ui/ArchivedChatsModal"),
  ArchivedChatsModal: jest.fn().mockImplementation(() => ({ open: jest.fn() })),
}));

const NONE: ReadonlySet<string> = new Set();

function chat(id: string, title: string, createdMs: number, extra: Partial<ChatHistoryItem> = {}) {
  return {
    id,
    title,
    createdAt: new Date(createdMs),
    lastAccessedAt: new Date(createdMs),
    ...extra,
  } satisfies ChatHistoryItem;
}

class FakeManager {
  items: ChatHistoryItem[] = [];
  open = NONE;
  running = NONE;
  waiting = NONE;
  attention = NONE;
  active = NONE;
  readonly listeners = new Set<() => void>();
  readonly events: string[] = [];
  starting = false;
  getIsStarting = () => this.starting;
  createSession = jest.fn(async () => {
    this.events.push("new chat");
  });
  openProjectLanding = jest.fn(async (projectId: string) => {
    this.events.push(`landing:${projectId}`);
  });
  getChatHistoryItems = jest.fn(async () => this.items);
  closeChatSession = jest.fn(async (_id: string) => {});
  getOpenChatIds = () => this.open;
  getRunningChatIds = () => this.running;
  getWaitingChatIds = () => this.waiting;
  getAttentionChatIds = () => this.attention;
  getActiveChatIds = () => this.active;
  activeProjectId = "";
  setChatPinned = jest.fn(async (id: string, pinned: boolean) => ({
    id,
    pinnedAt: pinned ? 9_000 : undefined,
  }));
  setChatArchived = jest.fn(async (id: string, archived: boolean) => ({
    id,
    archivedAt: archived ? 9_000 : undefined,
  }));
  updateChatTitle = jest.fn(async () => {});
  markRead = jest.fn(async (_id: string) => {});
  getActiveProjectId = () => this.activeProjectId;
  exitProject = jest.fn(async () => {});
  enterProject = jest.fn(async (projectId: string) => {
    this.events.push(`enter:${projectId}`);
    this.activeProjectId = projectId;
    this.emit();
  });
  historyRevision = 0;
  getHistoryRevision = () => this.historyRevision;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  emit(): void {
    for (const listener of this.listeners) listener();
  }
  reportHistoryChange(): void {
    this.historyRevision++;
    this.emit();
  }
}

class FakeMetadataCache {
  private readonly handlers = new Set<(...args: unknown[]) => void>();
  on = (_name: "changed", handler: (...args: unknown[]) => void) => {
    this.handlers.add(handler);
    return handler;
  };
  offref = (ref: (...args: unknown[]) => void) => {
    this.handlers.delete(ref);
  };
  change(frontmatter: Record<string, unknown> | undefined): void {
    for (const handler of this.handlers) handler({ path: "note.md" }, "", { frontmatter });
  }
}

const metadataCache = new FakeMetadataCache();

class FakeLocalStorage {
  readonly store = new Map<string, unknown>();
  loadLocalStorage = (key: string) => this.store.get(key) ?? null;
  saveLocalStorage = (key: string, value: unknown) => void this.store.set(key, value);
}

const createProject = jest.fn(async (project: { id: string; name: string }) => {
  projectsState.updateCachedProjectRecords([
    ...projectsState.getCachedProjectRecords(),
    projectRecord(project.id, project.name),
  ]);
});

function renderSidebar(
  manager: FakeManager,
  localStorage = new FakeLocalStorage(),
  customAgents?: CustomAgentStore
) {
  jest.mocked(ProjectFileManager.getInstance).mockReturnValue({
    deleteProject: jest.fn(async () => {}),
    createProject,
  } as unknown as ProjectFileManager);
  const plugin = {
    app: {
      metadataCache,
      vault: { on: jest.fn(() => ({})), offref: jest.fn() },
      loadLocalStorage: localStorage.loadLocalStorage,
      saveLocalStorage: localStorage.saveLocalStorage,
    },
    openChatSourceFile: jest.fn(async () => {}),
    loadChatById: jest.fn(async () => {}),
    activateAgentView: jest.fn(async () => {
      manager.events.push("view");
      return null;
    }),
    onClose: jest.fn(),
  };
  render(
    <AppContext.Provider value={plugin.app as unknown as App}>
      <SessionsSidebar
        manager={manager as unknown as AgentSessionManager}
        plugin={plugin as unknown as CopilotPlugin}
        customAgents={customAgents}
        onClose={plugin.onClose}
      />
    </AppContext.Provider>
  );
  return plugin;
}

function rowTitles(): string[] {
  return screen
    .queryAllByRole("button")
    .filter(
      (button) => !button.hasAttribute("aria-expanded") && !button.hasAttribute("aria-pressed")
    )
    .filter(
      (button) =>
        !/^(New chat|New project|Search chats|Sidebar options|Close Copilot Navigator|More actions|Show more|Pin chat|Unpin chat|Archive chat)/.test(
          button.getAttribute("aria-label") ?? button.textContent ?? ""
        )
    )
    .map((row) => row.textContent!.trim());
}

function preExpanded(...projectIds: string[]): FakeLocalStorage {
  const storage = new FakeLocalStorage();
  storage.saveLocalStorage("copilot:sessions-sidebar-expanded-projects:v1", projectIds);
  return storage;
}

function openMenuIn(row: HTMLElement): void {
  fireEvent.pointerDown(within(row).getByRole("button", { name: /^More actions/ }), {
    button: 0,
    ctrlKey: false,
  });
}

function projectRecord(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    project: { id, name, created: 1_000, UsageTimestamps: 0, ...extra },
    filePath: `Projects/${id}/project.md`,
    folderName: id,
  } as unknown as ProjectFileRecord;
}

describe("SessionsSidebar", () => {
  beforeAll(() => {
    installRadixMenuPolyfills();
    const cryptoObj = window.crypto as { randomUUID?: () => string };
    if (typeof cryptoObj.randomUUID !== "function") {
      let counter = 0;
      cryptoObj.randomUUID = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
    }
  });

  describe("SessionsSidebar()", () => {
    afterEach(() => {
      cleanup();
      projectsState.updateCachedProjectRecords([]);
      jest.clearAllMocks();
    });

    beforeEach(() => resetSettings());

    const COCO = { slug: "coco", name: "Coco", faceSrc: "face:coco" } as CustomAgent;

    function rowFaces(): (string | null)[] {
      return ["Plan the launch video", "Release notes", "Taxes"].map(
        (title) =>
          screen.getByRole("button", { name: title }).querySelector("img")?.getAttribute("src") ??
          null
      );
    }

    function agentChats(): ChatHistoryItem[] {
      return [
        chat("plan.md", "Plan the launch video", 3_000, { agent: "coco", backendId: "claude" }),
        chat("notes.md", "Release notes", 2_000, { backendId: "claude" }),
        chat("taxes.md", "Taxes", 1_000, { agent: "gone", backendId: "claude" }),
      ];
    }

    it("shows the agent's face on an agent chat's row, and the backend icon on a Copilot chat or a chat whose agent is gone, for https://github.com/Brevilabs/obsidian-copilot-private/issues/938", async () => {
      await setCustomAgentsAccess("team");
      const manager = new FakeManager();
      manager.items = agentChats();

      renderSidebar(manager, undefined, fakeAgentStore([COCO]).store);

      await waitFor(() => expect(rowFaces()).toEqual(["face:coco", null, null]));
    });

    it("updates an agent chat's row when the agent's face changes, without a reload, for https://github.com/Brevilabs/obsidian-copilot-private/issues/938", async () => {
      await setCustomAgentsAccess("team");
      const manager = new FakeManager();
      manager.items = agentChats();
      const agents = fakeAgentStore([COCO]);
      renderSidebar(manager, undefined, agents.store);
      await waitFor(() => expect(rowFaces()[0]).toBe("face:coco"));

      agents.publish([{ ...COCO, faceSrc: "face:coco?v=2" }]);

      expect(rowFaces()[0]).toBe("face:coco?v=2");
    });

    it("keeps the agent's face on an agent chat's row while the license does not carry custom agents, so a locked vault's chats stay recognizable, for https://github.com/Brevilabs/obsidian-copilot-private/issues/950", async () => {
      await setCustomAgentsAccess("plus-without-custom-agents");
      const manager = new FakeManager();
      manager.items = agentChats();

      renderSidebar(manager, undefined, fakeAgentStore([COCO]).store);

      await waitFor(() => expect(rowFaces()).toEqual(["face:coco", null, null]));
    });

    describe("activity", () => {
      const ACTIVITY = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1062";
      const TITLES = ["Alpha notes", "Bravo plan", "Charlie draft"];
      const threeChats = () => [
        chat("chats/alpha.md", "Alpha notes", 1_000, { lastReplyAt: 30_000, unread: true }),
        chat("chats/bravo.md", "Bravo plan", 2_000, { lastReplyAt: 20_000 }),
        chat("chats/charlie.md", "Charlie draft", 3_000, { lastReplyAt: 10_000 }),
      ];
      const cards = () =>
        screen
          .getAllByRole("button")
          .filter((button) => button.parentElement?.hasAttribute("data-recent-chat-card"));
      const cardTitles = () =>
        cards().map((card) => TITLES.find((title) => card.textContent!.includes(title)));
      const card = (title: string) => cards().find((each) => each.textContent!.includes(title))!;
      const isUnread = (title: string) => !!within(card(title)).queryByText("Unread result");

      async function showActivity(
        manager: FakeManager,
        customAgents?: CustomAgentStore,
        storage = new FakeLocalStorage()
      ) {
        const plugin = renderSidebar(manager, storage, customAgents);
        await screen.findByRole("button", { name: "Alpha notes" });
        fireEvent.click(screen.getByRole("button", { name: /^Show activity/ }));
        return plugin;
      }

      it(`moves a read chat to the top with a dot when a new reply lands in it for ${ACTIVITY}`, async () => {
        const manager = new FakeManager();
        manager.items = threeChats();
        await showActivity(manager);
        expect(cardTitles()).toEqual(["Alpha notes", "Bravo plan", "Charlie draft"]);

        manager.items = manager.items.map((item) =>
          item.id === "chats/charlie.md"
            ? { ...item, lastReplyAt: 40_000, unread: true as const }
            : item
        );
        act(() => manager.reportHistoryChange());

        await waitFor(() =>
          expect(cardTitles()).toEqual(["Charlie draft", "Alpha notes", "Bravo plan"])
        );
        expect(isUnread("Charlie draft")).toBe(true);
        expect(screen.getByRole("button", { name: /^Hide activity/ }).textContent).toBe("2");
      });

      it(`opens a card's chat, closing the Navigator, and keeps the card in place once it is read, though opening bumps its last use, for ${ACTIVITY}`, async () => {
        const manager = new FakeManager();
        manager.items = threeChats();
        const plugin = await showActivity(manager);

        fireEvent.click(card("Bravo plan"));
        await waitFor(() => expect(plugin.loadChatById).toHaveBeenCalledWith("chats/bravo.md"));
        expect(plugin.onClose).toHaveBeenCalledTimes(1);
        manager.items = manager.items.map((item) =>
          item.id === "chats/alpha.md"
            ? { ...item, unread: undefined, lastAccessedAt: new Date(99_000) }
            : item
        );
        manager.active = new Set(["chats/alpha.md"]);
        act(() => manager.reportHistoryChange());

        await waitFor(() => expect(isUnread("Alpha notes")).toBe(false));
        expect(cardTitles()).toEqual(["Alpha notes", "Bravo plan", "Charlie draft"]);
      });

      it(`marks a card read through the manager without opening it for ${ACTIVITY}`, async () => {
        const manager = new FakeManager();
        manager.items = threeChats();
        const plugin = await showActivity(manager);

        fireEvent.click(
          within(card("Alpha notes").parentElement!).getByRole("button", { name: "Mark as read" })
        );

        await waitFor(() => expect(manager.markRead).toHaveBeenCalledWith("chats/alpha.md"));
        expect(plugin.loadChatById).not.toHaveBeenCalled();
      });

      it(`keeps the open chat listed under Unread after it is read, until another chat is opened in its place, for ${ACTIVITY}`, async () => {
        const manager = new FakeManager();
        manager.items = threeChats();
        await showActivity(manager);
        fireEvent.click(screen.getByRole("radio", { name: "Unread" }));
        expect(cardTitles()).toEqual(["Alpha notes"]);

        manager.items = manager.items.map((item) =>
          item.id === "chats/alpha.md" ? { ...item, unread: undefined } : item
        );
        manager.active = new Set(["chats/alpha.md"]);
        act(() => manager.reportHistoryChange());
        await waitFor(() => expect(isUnread("Alpha notes")).toBe(false));
        expect(cardTitles()).toEqual(["Alpha notes"]);

        manager.active = new Set(["chats/bravo.md"]);
        act(() => manager.emit());

        await waitFor(() => expect(cardTitles()).toEqual(["Bravo plan"]));
      });

      it(`reopens on Activity under Unread after the Navigator closes, so the open chat is still listed, for ${ACTIVITY}`, async () => {
        const manager = new FakeManager();
        manager.items = threeChats();
        manager.active = new Set(["chats/bravo.md"]);
        const storage = new FakeLocalStorage();
        await showActivity(manager, undefined, storage);
        fireEvent.click(screen.getByRole("radio", { name: "Unread" }));

        cleanup();
        renderSidebar(manager, storage);

        await waitFor(() => expect(cardTitles()).toEqual(["Alpha notes", "Bravo plan"]));
        expect(
          screen.getByRole("button", { name: /^Hide activity/ }).getAttribute("aria-pressed")
        ).toBe("true");
        expect(screen.getByRole("radio", { name: "Unread" }).getAttribute("aria-checked")).toBe(
          "true"
        );
      });

      it(`archives a chat from its card so it leaves Activity for ${ACTIVITY}`, async () => {
        const manager = new FakeManager();
        manager.items = threeChats();
        await showActivity(manager);

        fireEvent.click(
          within(card("Bravo plan").parentElement!).getByRole("button", { name: "Archive chat" })
        );

        await waitFor(() => expect(cardTitles()).toEqual(["Alpha notes", "Charlie draft"]));
        expect(manager.setChatArchived).toHaveBeenCalledWith("chats/bravo.md", true);
      });

      it(`shows a teammate's name and face on its chat's card, and Copilot on the others and on a chat whose teammate was deleted, for ${ACTIVITY}`, async () => {
        await setCustomAgentsAccess("team");
        const manager = new FakeManager();
        manager.items = threeChats().map((item) => {
          if (item.id === "chats/bravo.md") return { ...item, agent: "coco", backendId: "claude" };
          if (item.id === "chats/charlie.md")
            return { ...item, agent: "gone", backendId: "claude" };
          return item;
        });
        await showActivity(manager, fakeAgentStore([COCO]).store);

        expect(card("Bravo plan").textContent).toContain("Coco");
        expect(card("Bravo plan").querySelector("img")?.getAttribute("src")).toBe("face:coco");
        expect(card("Alpha notes").textContent).toContain("Copilot");
        expect(card("Charlie draft").textContent).toContain("Copilot");
        expect(card("Charlie draft").textContent).not.toContain("gone");
      });
    });

    it("lists the saved chats the manager reports, newest first, once history loads for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Older", 1_000), chat("b.md", "Newer", 2_000)];

      renderSidebar(manager);

      await waitFor(() => expect(rowTitles()).toEqual(["Newer", "Older"]));
    });

    it("leaves archived chats out of the list for https://github.com/Brevilabs/obsidian-copilot-private/issues/805", async () => {
      const manager = new FakeManager();
      manager.items = [
        chat("live.md", "Live chat", 2_000),
        chat("shelved.md", "Shelved chat", 3_000, { archivedAt: 4_000 }),
      ];

      renderSidebar(manager);

      await waitFor(() => expect(rowTitles()).toEqual(["Live chat"]));
    });

    it("opens the clicked chat through the plugin, which also reveals the Agent view, and closes the Navigator so the chat shows, for https://github.com/Brevilabs/obsidian-copilot-private/issues/801 and https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      const manager = new FakeManager();
      manager.items = [chat("chats/a.md", "Alpha", 1_000)];
      const plugin = renderSidebar(manager);

      fireEvent.click(await screen.findByRole("button", { name: "Alpha" }));

      await waitFor(() => expect(plugin.loadChatById).toHaveBeenCalledWith("chats/a.md"));
      expect(plugin.onClose).toHaveBeenCalledTimes(1);
    });

    it("tells the user when the chat cannot be opened for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("chats/a.md", "Alpha", 1_000)];
      const plugin = renderSidebar(manager);
      plugin.loadChatById.mockRejectedValueOnce(new Error("Chat file not found."));

      fireEvent.click(await screen.findByRole("button", { name: "Alpha" }));

      await waitFor(() => expect(Notice).toHaveBeenCalledWith("Failed to load chat."));
    });

    it("highlights the row of the active chat and follows the manager when another chat becomes active for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 2_000), chat("b.md", "Beta", 1_000)];
      manager.active = new Set(["a.md"]);
      renderSidebar(manager);
      const current = () =>
        screen
          .getAllByRole("button")
          .filter((row) => row.getAttribute("aria-current") === "true")
          .map((row) => row.textContent!.trim());
      await waitFor(() => expect(current()).toEqual(["Alpha"]));

      manager.active = new Set(["b.md"]);
      act(() => manager.emit());

      await waitFor(() => expect(current()).toEqual(["Beta"]));
    });

    it("shows running, waiting, and unread statuses reported by the manager for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [
        chat("run.md", "Runner", 4_000),
        chat("wait.md", "Waiter", 3_000),
        chat("read.md", "Reader", 2_000),
        chat("idle.md", "Idler", 1_000),
      ];
      manager.running = new Set(["run.md"]);
      manager.waiting = new Set(["wait.md"]);
      manager.attention = new Set(["read.md"]);

      renderSidebar(manager);

      const row = (name: RegExp) => screen.findByRole("button", { name });
      expect(within(await row(/Runner/)).getByText("Responding")).toBeTruthy();
      expect(within(await row(/Waiter/)).getByText("Waiting for permission")).toBeTruthy();
      expect(within(await row(/Reader/)).getByText("Unread result")).toBeTruthy();
      expect(within(await row(/Idler/)).queryByRole("img")).toBeNull();
    });

    it("closes a chat's live session from its row menu through the manager for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      manager.open = new Set(["a.md"]);
      renderSidebar(manager);

      openMenuIn((await screen.findByRole("button", { name: /^Alpha/ })).parentElement!);
      fireEvent.click(screen.getByRole("menuitem", { name: "Shut down" }));

      await waitFor(() => expect(manager.closeChatSession).toHaveBeenCalledWith("a.md"));
    });

    it("tells the user when a chat's live session cannot be closed for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      manager.open = new Set(["a.md"]);
      manager.closeChatSession.mockRejectedValueOnce(new Error("Agent is busy."));
      renderSidebar(manager);

      openMenuIn((await screen.findByRole("button", { name: /^Alpha/ })).parentElement!);
      fireEvent.click(screen.getByRole("menuitem", { name: "Shut down" }));

      await waitFor(() =>
        expect(Notice).toHaveBeenCalledWith("Could not shut down chat: Agent is busy.")
      );
    });

    it("starts New chat where the user is, as the tab strip's + does, closes the Navigator and reveals the Agent view so its composer takes the focus for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      const plugin = renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      fireEvent.click(screen.getByRole("button", { name: "New chat" }));

      await waitFor(() => expect(manager.events).toEqual(["new chat", "view"]));
      expect(manager.createSession).toHaveBeenCalledWith();
      expect(plugin.onClose).toHaveBeenCalledTimes(1);
    });

    it("ignores New chat while another chat is still starting, as the tab strip's + does, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      const manager = new FakeManager();
      manager.starting = true;
      renderSidebar(manager);

      fireEvent.click(await screen.findByRole("button", { name: "New chat" }));

      expect(manager.createSession).not.toHaveBeenCalled();
    });

    it("reports a failed new chat without throwing for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      const failure = new Error("spawn failed");
      manager.createSession.mockRejectedValueOnce(failure);
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      fireEvent.click(screen.getByRole("button", { name: "New chat" }));

      await waitFor(() =>
        expect(logError).toHaveBeenCalledWith("[AgentMode] sidebar new chat failed", failure)
      );
      expect(Notice).toHaveBeenCalledWith("Failed to start a new chat. Please try again.");
    });

    it("reloads the list when a chat opens or finishes so new chats appear for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);

      manager.items = [chat("a.md", "Alpha", 1_000), chat("b.md", "Beta", 2_000)];
      manager.open = new Set(["b.md"]);
      act(() => manager.emit());
      await screen.findByRole("button", { name: "Beta" });

      manager.items = [chat("a.md", "Alpha", 1_000), chat("b.md", "Beta finished", 2_000)];
      manager.running = new Set(["b.md"]);
      act(() => manager.emit());
      await screen.findByRole("button", { name: /Beta finished/ });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(3);
    });

    it("does not reload the list for manager updates that change no open or running chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      act(() => manager.emit());
      act(() => manager.emit());

      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
    });

    it("reloads the list when a chat is deleted from another list so the row drops out for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000), chat("b.md", "Beta", 2_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      manager.items = [chat("b.md", "Beta", 2_000)];
      manager.historyRevision++;
      act(() => manager.emit());

      await waitFor(() => expect(screen.queryByRole("button", { name: "Alpha" })).toBeNull());
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(2);
    });

    it("reloads the list when an agent chat note's frontmatter changes so an archive from another list drops the row for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000), chat("b.md", "Beta", 2_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      manager.items = [
        chat("a.md", "Alpha", 1_000, { archivedAt: 5_000 }),
        chat("b.md", "Beta", 2_000),
      ];
      act(() => metadataCache.change({ mode: "agent", archivedAt: 5_000 }));

      await waitFor(() => expect(screen.queryByRole("button", { name: "Alpha" })).toBeNull());
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(2);
    });

    it("reloads once for a burst of agent chat note changes so a Sync download of many chats stays fast for https://github.com/Brevilabs/obsidian-copilot-private/issues/808", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });
      jest.useFakeTimers();

      try {
        manager.items = [chat("a.md", "Alpha", 1_000), chat("b.md", "Beta", 2_000)];
        act(() => {
          for (let i = 0; i < 50; i++) metadataCache.change({ mode: "agent" });
        });
        await act(() => jest.advanceTimersByTimeAsync(1_000));
      } finally {
        jest.useRealTimers();
      }

      await screen.findByRole("button", { name: "Beta" });
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(3);
    });

    it("ignores metadata changes of notes that are not agent chats for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      act(() => metadataCache.change(undefined));
      act(() => metadataCache.change({ tags: ["daily"] }));

      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(1);
    });

    it("groups saved chats into Projects and Recents and keeps the open folders across a reload for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      manager.items = [
        chat("a.md", "Loose chat", 1_000),
        chat("b.md", "Seedling notes", 2_000, { projectId: "garden" }),
      ];
      const storage = new FakeLocalStorage();
      renderSidebar(manager, storage);
      await screen.findByRole("button", { name: "Loose chat" });
      expect(screen.queryByRole("button", { name: "Seedling notes" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Show chats in Garden plans" }));
      expect(screen.getByRole("button", { name: "Seedling notes" })).toBeTruthy();

      cleanup();
      renderSidebar(manager, storage);
      expect(await screen.findByRole("button", { name: "Seedling notes" })).toBeTruthy();
    });

    it("keeps a folded group folded after a reload for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Loose chat", 1_000)];
      const storage = new FakeLocalStorage();
      renderSidebar(manager, storage);
      await screen.findByRole("button", { name: "Loose chat" });

      fireEvent.click(screen.getByRole("button", { name: "Recents" }));
      expect(screen.queryByRole("button", { name: "Loose chat" })).toBeNull();

      cleanup();
      renderSidebar(manager, storage);
      const header = await screen.findByRole("button", { name: "Recents" });
      expect(header.getAttribute("aria-expanded")).toBe("false");
      expect(screen.queryByRole("button", { name: "Loose chat" })).toBeNull();
    });

    it("orders projects newest created first, ignoring recent use, and leaves archived projects out for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      projectsState.updateCachedProjectRecords([
        projectRecord("stale", "Stale project", { created: 1_000, UsageTimestamps: 9_000 }),
        projectRecord("fresh", "Fresh project", { created: 5_000, UsageTimestamps: 1_000 }),
        projectRecord("shelved", "Shelved project", { created: 9_000, archivedAt: 9_500 }),
      ]);
      renderSidebar(new FakeManager());

      const folders = await screen.findAllByRole("button", {
        name: /^(?!New project$)\w+ project$/,
      });

      expect(folders.map((folder) => folder.textContent)).toEqual([
        "Fresh project",
        "Stale project",
      ]);
    });

    it("keeps a dragged project order across a reload for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", async () => {
      projectsState.updateCachedProjectRecords([
        projectRecord("older", "Older project", { created: 1_000 }),
        projectRecord("newer", "Newer project", { created: 5_000 }),
      ]);
      const storage = new FakeLocalStorage();
      renderSidebar(new FakeManager(), storage);
      const [newer] = await screen.findAllByRole("button", {
        name: /^(?!New project$)\w+ project$/,
      });
      jest.useFakeTimers();
      const layout = stackRowsVertically();
      try {
        dragByKeyboard(newer, "ArrowDown", 1);
      } finally {
        jest.useRealTimers();
        layout.mockRestore();
      }
      cleanup();
      renderSidebar(new FakeManager(), storage);

      const folders = await screen.findAllByRole("button", {
        name: /^(?!New project$)\w+ project$/,
      });
      expect(folders.map((folder) => folder.textContent)).toEqual([
        "Older project",
        "Newer project",
      ]);
    });

    it("moves a chat pinned from its row menu into Pinned for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      manager.items = [chat("b.md", "Seedling notes", 2_000, { projectId: "garden" })];
      renderSidebar(manager, preExpanded("garden"));
      const row = (await screen.findByRole("button", { name: "Seedling notes" })).parentElement!;

      openMenuIn(row);
      fireEvent.click(screen.getByRole("menuitem", { name: "Pin chat" }));

      const pinned = await screen.findByRole("region", { name: "Pinned" });
      expect(manager.setChatPinned).toHaveBeenCalledWith("b.md", true, undefined);
      expect(within(pinned).getByText("Seedling notes")).toBeTruthy();
      expect(screen.getAllByText("Seedling notes")).toHaveLength(1);
    });

    it("archives a chat from its row menu so the row disappears for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Loose chat", 1_000)];
      renderSidebar(manager);
      const row = (await screen.findByRole("button", { name: "Loose chat" })).parentElement!;

      openMenuIn(row);
      fireEvent.click(screen.getByRole("menuitem", { name: "Archive chat" }));

      await waitFor(() => expect(screen.queryByRole("button", { name: "Loose chat" })).toBeNull());
      expect(manager.setChatArchived).toHaveBeenCalledWith("a.md", true);
    });

    it("opens a note-backed chat's note from its row menu for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Loose chat", 1_000)];
      const plugin = renderSidebar(manager);
      const row = (await screen.findByRole("button", { name: "Loose chat" })).parentElement!;

      openMenuIn(row);
      fireEvent.click(screen.getByRole("menuitem", { name: "Open chat note" }));

      await waitFor(() => expect(plugin.openChatSourceFile).toHaveBeenCalledWith("a.md"));
    });

    it("opens the Archived dialog with the archived chats and projects from the header menu for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      projectsState.updateCachedProjectRecords([
        projectRecord("shelved", "Shelved project", { archivedAt: 9_500 }),
      ]);
      const manager = new FakeManager();
      manager.items = [
        chat("live.md", "Live chat", 2_000),
        chat("shelved.md", "Shelved chat", 3_000, { archivedAt: 4_000 }),
      ];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Live chat" });

      fireEvent.pointerDown(screen.getByRole("button", { name: "Sidebar options" }), {
        button: 0,
        ctrlKey: false,
      });
      fireEvent.click(screen.getByRole("menuitem", { name: "View archived" }));

      const [, chats, projects] = jest.mocked(ArchivedChatsModal).mock.calls[0];
      expect(chats.map((item) => item.id)).toEqual(["shelved.md"]);
      expect(projects.map((project) => project.id)).toEqual(["shelved"]);
    });

    it("reveals the Agent view after entering a project opened from the Archived dialog, and closes the Navigator so the project shows, for https://github.com/Brevilabs/obsidian-copilot-private/issues/802 and https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      const plugin = renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });
      fireEvent.pointerDown(screen.getByRole("button", { name: "Sidebar options" }), {
        button: 0,
        ctrlKey: false,
      });
      fireEvent.click(screen.getByRole("menuitem", { name: "View archived" }));

      const [, , , actions] = jest.mocked(ArchivedChatsModal).mock.calls[0];
      await actions.onOpenProject("shelved");

      expect(manager.events).toEqual(["enter:shelved", "view"]);
      expect(plugin.onClose).toHaveBeenCalledTimes(1);
    });

    it("opens a chat picked in the Archived dialog and closes the Navigator so the chat shows, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      const plugin = renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });
      fireEvent.pointerDown(screen.getByRole("button", { name: "Sidebar options" }), {
        button: 0,
        ctrlKey: false,
      });
      fireEvent.click(screen.getByRole("menuitem", { name: "View archived" }));

      const [, , , actions] = jest.mocked(ArchivedChatsModal).mock.calls[0];
      await actions.onOpen("shelved.md");

      expect(plugin.loadChatById).toHaveBeenCalledWith("shelved.md");
      expect(plugin.onClose).toHaveBeenCalledTimes(1);
    });

    it("leaves the project when the open project is deleted from its folder menu, as the landing list does, for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      manager.activeProjectId = "garden";
      renderSidebar(manager);
      const folder = (await screen.findByRole("button", { name: "Garden plans" })).parentElement!;

      openMenuIn(folder);
      fireEvent.click(screen.getByRole("menuitem", { name: "Delete project" }));
      await mockDeleteConfirmations[0]();

      expect(manager.exitProject).toHaveBeenCalledTimes(1);
    });

    it("opens the project's home from its row and leaves the folder folded for https://github.com/Brevilabs/obsidian-copilot-private/issues/840", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      manager.items = [chat("b.md", "Seedling notes", 2_000, { projectId: "garden" })];
      renderSidebar(manager);

      fireEvent.click(await screen.findByRole("button", { name: "Garden plans" }));

      await waitFor(() => expect(manager.events).toEqual(["landing:garden", "view"]));
      expect(screen.queryByRole("button", { name: "Seedling notes" })).toBeNull();
    });

    it("expands the folder from its chevron without opening its project, so the current chat stays for https://github.com/Brevilabs/obsidian-copilot-private/issues/840", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      manager.items = [chat("b.md", "Seedling notes", 2_000, { projectId: "garden" })];
      const plugin = renderSidebar(manager);

      fireEvent.click(await screen.findByRole("button", { name: "Show chats in Garden plans" }));

      expect(screen.getByRole("button", { name: "Seedling notes" })).toBeTruthy();
      expect(manager.openProjectLanding).not.toHaveBeenCalled();
      expect(plugin.activateAgentView).not.toHaveBeenCalled();
    });

    it("opens the project landing from the folder's plus without expanding the folder, and closes the Navigator so the landing shows, for https://github.com/Brevilabs/obsidian-copilot-private/issues/803 and https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      manager.items = [chat("b.md", "Seedling notes", 2_000, { projectId: "garden" })];
      const plugin = renderSidebar(manager);

      fireEvent.click(await screen.findByRole("button", { name: "New chat in Garden plans" }));

      await waitFor(() => expect(manager.events).toEqual(["landing:garden", "view"]));
      expect(plugin.onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("button", { name: "Seedling notes" })).toBeNull();
    });

    it("reports a project that cannot be opened without throwing for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
      projectsState.updateCachedProjectRecords([projectRecord("garden", "Garden plans")]);
      const manager = new FakeManager();
      const failure = new Error("spawn failed");
      manager.openProjectLanding.mockRejectedValueOnce(failure);
      renderSidebar(manager);

      fireEvent.click(await screen.findByRole("button", { name: "New chat in Garden plans" }));

      await waitFor(() =>
        expect(logError).toHaveBeenCalledWith("[AgentMode] sidebar open project failed", failure)
      );
      expect(Notice).toHaveBeenCalledWith("Failed to open project. Please try again.");
    });

    it("highlights the folder of the open project landing for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
      projectsState.updateCachedProjectRecords([
        projectRecord("garden", "Garden plans"),
        projectRecord("thesis", "Thesis"),
      ]);
      const manager = new FakeManager();
      manager.activeProjectId = "garden";
      renderSidebar(manager);

      expect(
        (await screen.findByRole("button", { name: "Garden plans" })).getAttribute("aria-current")
      ).toBe("true");
      expect(
        screen.getByRole("button", { name: "Thesis" }).getAttribute("aria-current")
      ).toBeNull();
    });

    it("creates a project from the new project dialog, opens its landing and selects its folder for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
      const manager = new FakeManager();
      const plugin = renderSidebar(manager);
      await screen.findByRole("button", { name: "New project" });

      fireEvent.click(screen.getByRole("button", { name: "New project" }));
      const field = within(screen.getByRole("dialog", { name: "New project" })).getByRole(
        "textbox"
      );
      fireEvent.change(field, { target: { value: "Garden plans" } });
      await act(async () => {
        fireEvent.keyDown(field, { key: "Enter" });
      });

      expect(createProject).toHaveBeenCalledWith(expect.objectContaining({ name: "Garden plans" }));
      expect(manager.enterProject).toHaveBeenCalledWith(createProject.mock.calls[0][0].id);
      expect(plugin.activateAgentView).toHaveBeenCalledTimes(1);
      expect(manager.events[0]).toMatch(/^enter:/);
      expect(screen.queryByRole("dialog", { name: "New project" })).toBeNull();
      expect(
        (await screen.findByRole("button", { name: "Garden plans" })).getAttribute("aria-current")
      ).toBe("true");
    });

    it("keeps the new project dialog open and reports createProject's error when the name is taken for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
      const manager = new FakeManager();
      renderSidebar(manager);
      createProject.mockRejectedValueOnce(
        new Error('A project with the name "Garden plans" already exists')
      );
      fireEvent.click(await screen.findByRole("button", { name: "New project" }));
      const field = within(screen.getByRole("dialog", { name: "New project" })).getByRole(
        "textbox"
      );
      fireEvent.change(field, { target: { value: "Garden plans" } });

      await act(async () => {
        fireEvent.keyDown(field, { key: "Enter" });
      });

      expect(Notice).toHaveBeenCalledWith('A project with the name "Garden plans" already exists');
      expect(screen.getByRole("dialog", { name: "New project" })).toBeTruthy();
      expect(manager.enterProject).not.toHaveBeenCalled();
    });

    it("reloads the list when a project is archived so its chats drop out for https://github.com/Brevilabs/obsidian-copilot-private/issues/806", async () => {
      const manager = new FakeManager();
      manager.items = [chat("a.md", "Alpha", 1_000)];
      renderSidebar(manager);
      await screen.findByRole("button", { name: "Alpha" });

      manager.items = [];
      act(() =>
        projectsState.updateCachedProjectRecords([
          {
            project: { id: "proj", archivedAt: 5_000 },
            filePath: "Projects/proj/project.md",
            folderName: "proj",
          } as unknown as ProjectFileRecord,
        ])
      );

      await waitFor(() => expect(screen.queryByRole("button", { name: "Alpha" })).toBeNull());
      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(2);
    });
  });
});
