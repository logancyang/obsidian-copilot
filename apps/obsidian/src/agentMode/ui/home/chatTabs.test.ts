import {
  CHAT_TABS_STORAGE_KEY,
  ChatTabStore,
  chatTabStoreFor,
  findChatTab,
} from "@/agentMode/ui/home/chatTabs";

const ISSUE_1162 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1162";

function memoryStorage(initial?: unknown) {
  const saved = new Map<string, unknown>();
  if (initial !== undefined) saved.set(CHAT_TABS_STORAGE_KEY, initial);
  return {
    saved,
    loadLocalStorage: (key: string) => saved.get(key) ?? null,
    saveLocalStorage: (key: string, value: unknown) => void saved.set(key, value),
  };
}

describe("chatTabs", () => {
  describe("findChatTab()", () => {
    it(`finds the tab that shares any id with the chat, and -1 when none does (${ISSUE_1162})`, () => {
      const tabs = [["chats/a.md"], ["claude:s2", "chats/b.md"]];

      expect(findChatTab(tabs, ["chats/b.md"])).toBe(1);
      expect(findChatTab(tabs, ["claude:s9"])).toBe(-1);
    });
  });

  describe("chatTabStoreFor()", () => {
    it(`hands every view of one vault the same tabs, so two Copilot Chat panes stay in step (${ISSUE_1162})`, () => {
      const app = memoryStorage();

      chatTabStoreFor(app).open(["chats/a.md"]);

      expect(chatTabStoreFor(app).getTabs()).toEqual([["chats/a.md"]]);
      expect(chatTabStoreFor(memoryStorage()).getTabs()).toEqual([]);
    });
  });

  describe("ChatTabStore", () => {
    describe("constructor()", () => {
      it(`restores the tabs this device saved, dropping entries that are not lists of chat ids (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(
          memoryStorage([["chats/a.md"], "chats/b.md", [7, ""], ["claude:s2", 3]])
        );

        expect(store.getTabs()).toEqual([["chats/a.md"], ["claude:s2"]]);
      });

      it(`starts with no tabs, as one shared empty list, when nothing was saved (${ISSUE_1162})`, () => {
        const first = new ChatTabStore(memoryStorage());
        const second = new ChatTabStore(memoryStorage({ not: "a list" }));

        expect(first.getTabs()).toEqual([]);
        expect(first.getTabs()).toBe(second.getTabs());
      });
    });

    describe("open()", () => {
      it(`adds a tab for a chat that has none, after the existing tabs, and saves the list (${ISSUE_1162})`, () => {
        const storage = memoryStorage();
        const store = new ChatTabStore(storage);
        const listener = jest.fn();
        store.subscribe(listener);

        store.open(["chats/a.md"]);
        store.open(["chats/b.md"]);

        expect(store.getTabs()).toEqual([["chats/a.md"], ["chats/b.md"]]);
        expect(storage.saved.get(CHAT_TABS_STORAGE_KEY)).toEqual(store.getTabs());
        expect(listener).toHaveBeenCalledTimes(2);
      });

      it(`keeps one tab when a chat that already has one opens again (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(memoryStorage([["chats/a.md"], ["chats/b.md"]]));
        const before = store.getTabs();

        store.open(["chats/a.md"]);

        expect(store.getTabs()).toBe(before);
      });

      it(`does nothing for a chat with no ids yet (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(memoryStorage());

        store.open([]);

        expect(store.getTabs()).toEqual([]);
      });
    });

    describe("update()", () => {
      it(`adds a chat's new id, such as its note path after the first save, to its existing tab (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(memoryStorage([["claude:s1"]]));

        store.update(["chats/a.md", "claude:s1"]);
        store.open(["chats/a.md"]);

        expect(store.getTabs()).toEqual([["claude:s1", "chats/a.md"]]);
      });

      it(`never adds a tab for a chat that has none (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(memoryStorage([["chats/a.md"]]));

        store.update(["chats/c.md"]);

        expect(store.getTabs()).toEqual([["chats/a.md"]]);
      });
    });

    describe("close()", () => {
      it(`removes only the chat's tab and saves the rest (${ISSUE_1162})`, () => {
        const storage = memoryStorage([["chats/a.md"], ["chats/b.md"]]);
        const store = new ChatTabStore(storage);

        store.close(["chats/a.md"]);

        expect(store.getTabs()).toEqual([["chats/b.md"]]);
        expect(storage.saved.get(CHAT_TABS_STORAGE_KEY)).toEqual([["chats/b.md"]]);
      });
    });

    describe("retain()", () => {
      it(`drops tabs whose chat no longer exists, as after Delete, and keeps the rest in order (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(
          memoryStorage([["chats/a.md"], ["chats/gone.md"], ["chats/b.md"]])
        );

        store.retain((id) => id !== "chats/gone.md");

        expect(store.getTabs()).toEqual([["chats/a.md"], ["chats/b.md"]]);
      });

      it(`leaves the list and its listeners alone when every tab's chat still exists (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(memoryStorage([["chats/a.md"]]));
        const listener = jest.fn();
        store.subscribe(listener);

        store.retain(() => true);

        expect(listener).not.toHaveBeenCalled();
      });
    });

    describe("subscribe()", () => {
      it(`stops calling a listener once it unsubscribes (${ISSUE_1162})`, () => {
        const store = new ChatTabStore(memoryStorage());
        const listener = jest.fn();
        const unsubscribe = store.subscribe(listener);

        unsubscribe();
        store.open(["chats/a.md"]);

        expect(listener).not.toHaveBeenCalled();
      });
    });
  });
});
