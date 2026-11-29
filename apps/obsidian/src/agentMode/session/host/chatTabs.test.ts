import { EMPTY_CLIENT_VIEW } from "@copilot/protocol/view";
import { chatTabs, type TabChat } from "@/agentMode/session/host/chatTabs";
import { FakeTabChat, FakeTabsManager } from "@/agentMode/session/host/testing/fakeTabsManager";
import type { LiveChatTab } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { TabExtension } from "@copilot/protocol/tabs";

jest.mock("@/logger", () => ({ logError: jest.fn(), logWarn: jest.fn(), logInfo: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/612";

function slugOnly(chat: TabChat): TabExtension<LiveChatTab> {
  return { agentSlug: chat.agentSlug, askedAgentWaitsOn: null };
}

function tabsOf(manager: FakeTabsManager, extend = slugOnly) {
  return chatTabs(manager, extend);
}

describe("chatTabs", () => {
  describe("chatTabs()", () => {
    describe("tabs", () => {
      it("reads one plain entry per tabbed chat, in the manager's tab order, with the fields the tab strip renders", () => {
        const manager = new FakeTabsManager([
          new FakeTabChat("chat-1", { label: "Plan the garden", needsAttention: true }),
          new FakeTabChat("chat-2", {
            backendId: "codex",
            projectId: "project-1",
            agentSlug: "leo",
            status: "running",
          }),
        ]);

        expect(tabsOf(manager).tabs.read()).toEqual([
          {
            liveChatId: "chat-1",
            backendId: "claude",
            projectId: "__global__",
            status: "idle",
            label: "Plan the garden",
            needsAttention: true,
            agentSlug: null,
            askedAgentWaitsOn: null,
          },
          {
            liveChatId: "chat-2",
            backendId: "codex",
            projectId: "project-1",
            status: "running",
            label: null,
            needsAttention: false,
            agentSlug: "leo",
            askedAgentWaitsOn: null,
          },
        ]);
      });

      it.each(["starting", "idle", "running", "awaiting_permission", "error"] as const)(
        "carries a %s chat's status on its tab",
        (status) => {
          const manager = new FakeTabsManager([new FakeTabChat("chat-1", { status })]);

          expect(tabsOf(manager).tabs.read()[0].status).toBe(status);
        }
      );

      it(`keeps the core fields when the app's extension names one of them, so a feature cannot relabel or move a tab (${ISSUE})`, () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1", { label: "Mine" })]);
        const meddling = () =>
          ({
            agentSlug: null,
            askedAgentWaitsOn: null,
            label: "Theirs",
          }) as TabExtension<LiveChatTab>;

        expect(tabsOf(manager, meddling).tabs.read()[0].label).toBe("Mine");
      });

      it("returns the same list while no tab changed, and a new one once a tab's label changes", () => {
        const chat = new FakeTabChat("chat-1");
        const tabs = tabsOf(new FakeTabsManager([chat])).tabs;
        const first = tabs.read();

        expect(tabs.read()).toBe(first);
        chat.setLabel("Renamed");
        expect(tabs.read()).not.toBe(first);
        expect(tabs.read()[0].label).toBe("Renamed");
      });

      it("reads the same frozen empty list for every read while no chat has a tab", () => {
        const tabs = tabsOf(new FakeTabsManager()).tabs;

        expect(tabs.read()).toEqual([]);
        expect(Object.isFrozen(tabs.read())).toBe(true);
        expect(tabs.read()).toBe(tabsOf(new FakeTabsManager()).tabs.read());
      });

      it("tells its listener when the tab set changes and when a tabbed chat's status, label, attention or messages change", () => {
        const chat = new FakeTabChat("chat-1");
        const manager = new FakeTabsManager([chat]);
        const onChange = jest.fn();
        tabsOf(manager).tabs.subscribe(onChange);

        manager.change({ chats: [chat] });
        chat.setStatus("running");
        chat.setLabel("Plan");
        chat.setNeedsAttention(true);
        for (const listener of chat.listeners) listener.onMessagesChanged();

        expect(onChange).toHaveBeenCalledTimes(5);
      });

      it("listens to a chat once it gains a tab, stops once it loses it, and stops everything on unsubscribe", () => {
        const first = new FakeTabChat("chat-1");
        const second = new FakeTabChat("chat-2");
        const manager = new FakeTabsManager([first]);
        const stop = tabsOf(manager).tabs.subscribe(jest.fn());
        expect([first.listeners.size, second.listeners.size]).toEqual([1, 0]);

        manager.change({ chats: [first, second] });
        expect([first.listeners.size, second.listeners.size]).toEqual([1, 1]);

        manager.change({ chats: [second] });
        expect([first.listeners.size, second.listeners.size]).toEqual([0, 1]);

        stop();
        expect([second.listeners.size, manager.listeners.size]).toEqual([0, 0]);
      });
    });

    describe("isCreatingChat", () => {
      it("reads whether the manager is starting a chat and tells its listener when that changes", () => {
        const manager = new FakeTabsManager();
        const { isCreatingChat } = tabsOf(manager);
        const onChange = jest.fn();
        const stop = isCreatingChat.subscribe(onChange);

        expect(isCreatingChat.read()).toBe(false);
        manager.change({ starting: true });
        expect(isCreatingChat.read()).toBe(true);
        expect(onChange).toHaveBeenCalledTimes(1);
        stop();
        expect(manager.listeners.size).toBe(0);
      });
    });

    describe("views", () => {
      it("opens a view of the manager's own for each connection, reads each one apart, and closes it when the connection ends", () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1"), new FakeTabChat("chat-2")]);
        const { views } = tabsOf(manager);
        const onChange = jest.fn();
        const stop = views.subscribe(onChange);
        const desktop = views.open();
        const phone = views.open();

        manager.showChat(desktop, "chat-1");
        manager.setView(phone, { shown: "chat-2", scopeId: "garden" });

        expect(desktop).not.toBe(phone);
        expect(views.read(desktop)).toEqual({ shown: "chat-1", scopeId: "__global__" });
        expect(views.read(phone)).toEqual({ shown: "chat-2", scopeId: "garden" });
        expect(onChange).toHaveBeenCalledTimes(2);
        views.close(phone);
        expect(manager.closedViews).toEqual([phone]);
        stop();
        expect(manager.listeners.size).toBe(0);
      });
    });

    describe("run()", () => {
      it("starts a chat shown in the asking connection's view for createChat and answers once the chat exists", async () => {
        const manager = new FakeTabsManager();

        await expect(tabsOf(manager).run({ name: "createChat" }, "phone")).resolves.toEqual({
          ok: true,
        });
        expect(manager.created).toEqual(["phone"]);
      });

      it(`answers createChat as failed without the error's text when the chat cannot start, and logs the error on the host (${ISSUE})`, async () => {
        const manager = new FakeTabsManager();
        const error = new Error("spawn /Users/someone/.local/bin/claude ENOENT");
        manager.createSession = async () => {
          throw error;
        };

        const result = await tabsOf(manager).run({ name: "createChat" }, "desktop");

        expect(result).toMatchObject({ ok: false, code: "failed" });
        expect(JSON.stringify(result)).not.toContain("/Users/someone");
        expect(logError).toHaveBeenCalledWith("[AgentMode] createChat failed", error);
      });

      it("takes a tab off the strip for closeTab without closing its chat, moving the asking connection's view", async () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);

        await expect(
          tabsOf(manager).run({ name: "closeTab", liveChatId: "chat-1" }, "phone")
        ).resolves.toEqual({ ok: true });
        expect(manager.detached).toEqual([["phone", "chat-1"]]);
      });

      it("renames a tabbed chat for renameChat", async () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);

        await expect(
          tabsOf(manager).run(
            { name: "renameChat", liveChatId: "chat-1", label: "Plan" },
            "desktop"
          )
        ).resolves.toEqual({ ok: true });
        expect(manager.renamed).toEqual([["chat-1", "Plan"]]);
      });

      it("shows the named chat, or no chat, in the asking connection's view for showChat", async () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);
        const tabs = tabsOf(manager);

        await expect(
          tabs.run({ name: "showChat", liveChatId: "chat-1" }, "phone")
        ).resolves.toEqual({ ok: true });
        expect(manager.getView("phone").shown).toBe("chat-1");
        await tabs.run({ name: "showChat", liveChatId: null }, "phone");
        expect(manager.getView("phone").shown).toBeNull();
      });

      it("enters the named project in the asking connection's view for enterScope and answers once it is entered", async () => {
        const manager = new FakeTabsManager();

        await expect(
          tabsOf(manager).run({ name: "enterScope", scopeId: "garden" }, "phone")
        ).resolves.toEqual({ ok: true });
        expect(manager.entered).toEqual([["phone", "garden"]]);
      });

      it(`refuses enterScope for a project the host does not have as invalid (${ISSUE})`, async () => {
        const manager = new FakeTabsManager();
        manager.enterProject = async () => false;

        await expect(
          tabsOf(manager).run({ name: "enterScope", scopeId: "deleted" }, "phone")
        ).resolves.toMatchObject({ ok: false, code: "invalid" });
        expect(manager.getView("phone")).toEqual(EMPTY_CLIENT_VIEW);
      });

      it(`answers enterScope as failed without the error's text when the project cannot open, and logs the error on the host (${ISSUE})`, async () => {
        const manager = new FakeTabsManager();
        const error = new Error("spawn /Users/someone/.local/bin/claude ENOENT");
        manager.enterProject = async () => {
          throw error;
        };

        const result = await tabsOf(manager).run(
          { name: "enterScope", scopeId: "garden" },
          "desktop"
        );

        expect(result).toMatchObject({ ok: false, code: "failed" });
        expect(JSON.stringify(result)).not.toContain("/Users/someone");
        expect(logError).toHaveBeenCalledWith("[AgentMode] enterScope failed", error);
      });

      it.each([
        { name: "closeTab", liveChatId: "gone" },
        { name: "renameChat", liveChatId: "gone", label: "Plan" },
        { name: "showChat", liveChatId: "gone" },
      ] as const)("refuses $name for a chat that is not open as unknown_chat", async (command) => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);

        await expect(tabsOf(manager).run(command, "desktop")).resolves.toMatchObject({
          ok: false,
          code: "unknown_chat",
        });
        expect([manager.detached, manager.renamed, manager.getView("desktop").shown]).toEqual([
          [],
          [],
          null,
        ]);
      });

      it.each([
        ["closeTab without a chat id", { name: "closeTab", liveChatId: 7 }],
        [
          "renameChat with a label that is not text",
          { name: "renameChat", liveChatId: "chat-1", label: null },
        ],
        ["showChat with a chat id that is not text", { name: "showChat", liveChatId: 7 }],
        ["enterScope without a project id", { name: "enterScope" }],
        ["a command the host does not know", { name: "reorderTabs" }],
      ])(`refuses %s as invalid (${ISSUE})`, async (_, command) => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);

        await expect(
          tabsOf(manager).run(
            command as unknown as Parameters<ReturnType<typeof chatTabs>["run"]>[0],
            "desktop"
          )
        ).resolves.toMatchObject({ ok: false, code: "invalid" });
        expect([manager.detached, manager.renamed, manager.entered]).toEqual([[], [], []]);
      });
    });
  });
});
