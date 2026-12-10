import { AgentInputDraftStore } from "@/agentMode/session/AgentInputDraftStore";
import { DEFAULT_SETTINGS } from "@/constants";
import { settingsAtom, settingsStore, updateSetting } from "@/settings/model";
import type { QuoteContext } from "@/types/message";
import { TFile, TFolder, type App, type TAbstractFile } from "obsidian";

// eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast -- minimal path-only stub for draft state tests
const file = (path: string): TFile => ({ path }) as unknown as TFile;

const vaultFile = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);
const vaultFolder = (path: string): TFolder =>
  new (TFolder as unknown as new (path: string) => TFolder)(path);

type RenameListener = (file: TAbstractFile, oldPath: string) => void;

function buildStore({ live = ["a"], activeFile = null as TFile | null } = {}) {
  const liveIds = new Set(live);
  const renameListeners = new Set<RenameListener>();
  const vault = {
    on: (_name: "rename", listener: RenameListener) => {
      renameListeners.add(listener);
      return listener;
    },
    offref: (ref: RenameListener) => renameListeners.delete(ref),
  };
  const app = { vault, workspace: { getActiveFile: () => activeFile } } as unknown as App;
  const store = new AgentInputDraftStore(app, (id) => liveIds.has(id));
  const rename = (file: TAbstractFile, oldPath: string) =>
    renameListeners.forEach((listener) => listener(file, oldPath));
  return { store, liveIds, rename };
}

function noteQuote(id: string, notePath: string, noteTitle: string): QuoteContext {
  return {
    id,
    sourceType: "note",
    quoted: true,
    content: `${id} passage`,
    notePath,
    noteTitle,
    startLine: 3,
    endLine: 4,
  };
}

describe("AgentInputDraftStore", () => {
  afterEach(() => settingsStore.set(settingsAtom, DEFAULT_SETTINGS));

  describe("constructor()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1099 points every chat's pinned quotes from a renamed or moved note at its new path and title", () => {
      const { store, rename } = buildStore({ live: ["a", "b"] });
      const chatQuote: QuoteContext = { id: "c1", sourceType: "chat", content: "Use Postgres" };
      const otherNote = noteQuote("n2", "Plans/Budget.md", "Budget");
      store.update("a", (draft) => ({
        ...draft,
        quotes: [noteQuote("n1", "Plans/Launch.md", "Launch"), chatQuote, otherNote],
      }));
      store.update("b", (draft) => ({
        ...draft,
        quotes: [noteQuote("n3", "Plans/Launch.md", "Launch")],
      }));

      rename(vaultFile("Archive/Launch v2.md"), "Plans/Launch.md");

      expect(store.get("a")?.quotes).toEqual([
        noteQuote("n1", "Archive/Launch v2.md", "Launch v2"),
        chatQuote,
        otherNote,
      ]);
      expect(store.get("b")?.quotes).toEqual([
        noteQuote("n3", "Archive/Launch v2.md", "Launch v2"),
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1099 points the quotes of a message waiting in the send queue at the renamed note's new path and title, so it sends and restores the current path", () => {
      const { store, rename } = buildStore();
      const otherNote = noteQuote("n2", "Plans/Budget.md", "Budget");
      store.update("a", (draft) => ({
        ...draft,
        queue: [
          { id: "m1", text: "Review", rawInput: "Review" },
          {
            id: "m2",
            text: "Compare",
            rawInput: "Compare",
            context: {
              notes: [],
              urls: [],
              selectedTextContexts: [noteQuote("n1", "Plans/Launch.md", "Launch"), otherNote],
            },
          },
        ],
      }));

      rename(vaultFile("Archive/Launch v2.md"), "Plans/Launch.md");

      expect(store.get("a")?.queue).toEqual([
        { id: "m1", text: "Review", rawInput: "Review" },
        {
          id: "m2",
          text: "Compare",
          rawInput: "Compare",
          context: {
            notes: [],
            urls: [],
            selectedTextContexts: [noteQuote("n1", "Archive/Launch v2.md", "Launch v2"), otherNote],
          },
        },
      ]);
    });

    it("leaves drafts unchanged, without notifying, when the renamed item holds no pinned or queued quote", () => {
      const { store, rename } = buildStore();
      const quotes = [noteQuote("n1", "Plans/Launch.md", "Launch")];
      const queue = [
        {
          id: "m1",
          text: "Compare",
          rawInput: "Compare",
          context: { notes: [], urls: [], selectedTextContexts: quotes },
        },
      ];
      store.update("a", (draft) => ({ ...draft, quotes, queue }));
      const listener = jest.fn();
      store.subscribe(listener);

      rename(vaultFile("Plans/Budget v2.md"), "Plans/Budget.md");
      rename(vaultFolder("Archive"), "Plans");

      expect(store.get("a")?.quotes).toBe(quotes);
      expect(store.get("a")?.queue).toBe(queue);
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe("get()", () => {
    it("returns nothing for a chat input that has never been written", () => {
      const { store } = buildStore();

      expect(store.get("a")).toBeUndefined();
    });
  });

  describe("update()", () => {
    it("seeds a first write that includes the active note and web tab", () => {
      const { store } = buildStore();

      store.update("a", (draft) => ({ ...draft, input: "hello" }));

      expect(store.get("a")).toEqual({
        input: "hello",
        images: [],
        contextNotes: [],
        contextFolders: [],
        quotes: [],
        includeActiveNote: true,
        includeActiveWebTab: true,
        loading: false,
        queue: [],
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3663 seeds a first write without the active note when auto-attach is off", () => {
      updateSetting("autoAttachActiveNote", false);
      const { store } = buildStore();

      store.update("a", (draft) => ({ ...draft, input: "hello" }));

      expect(store.get("a")?.includeActiveNote).toBe(false);
      expect(store.get("a")?.includeActiveWebTab).toBe(true);
    });

    it("notifies subscribers only when the draft changes", () => {
      const { store } = buildStore();
      const listener = jest.fn();
      store.subscribe(listener);

      store.update("a", (draft) => ({ ...draft, input: "hello" }));
      store.update("a", (draft) => draft);

      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("drops a write to a chat input the manager no longer owns", () => {
      const { store } = buildStore({ live: [] });

      store.update("a", (draft) => ({ ...draft, input: "late turn result" }));

      expect(store.get("a")).toBeUndefined();
    });
  });

  describe("addContextNote()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 appends a note once, keeping existing attachments", () => {
      const { store } = buildStore();
      const existing = file("Existing.md");
      const clicked = file("Clicked.md");
      store.update("a", (draft) => ({ ...draft, contextNotes: [existing] }));

      store.addContextNote("a", clicked);
      store.addContextNote("a", clicked);

      expect(store.get("a")?.contextNotes).toEqual([existing, clicked]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 replaces the dynamic Active Note badge when the added note is the active note", () => {
      const clicked = file("Clicked.md");
      const { store } = buildStore({ activeFile: clicked });

      store.addContextNote("a", clicked);

      expect(store.get("a")?.includeActiveNote).toBe(false);
      expect(store.get("a")?.contextNotes).toEqual([clicked]);
    });

    it("keeps the Active Note badge when the added note is a different note", () => {
      const { store } = buildStore({ activeFile: file("Open.md") });

      store.addContextNote("a", file("Other.md"));

      expect(store.get("a")?.includeActiveNote).toBe(true);
    });
  });

  describe("prune()", () => {
    it("drops drafts for chat inputs that are no longer live and keeps the rest", () => {
      const { store, liveIds } = buildStore({ live: ["a", "b"] });
      store.update("a", (draft) => ({ ...draft, input: "a text" }));
      store.update("b", (draft) => ({ ...draft, input: "b text" }));
      liveIds.delete("a");

      store.prune();

      expect(store.get("a")).toBeUndefined();
      expect(store.get("b")?.input).toBe("b text");
    });
  });

  describe("dispose()", () => {
    it("stops following vault renames", () => {
      const { store, rename } = buildStore();
      const quotes = [noteQuote("n1", "Plans/Launch.md", "Launch")];
      store.update("a", (draft) => ({ ...draft, quotes }));

      store.dispose();
      rename(vaultFile("Archive/Launch.md"), "Plans/Launch.md");

      expect(store.get("a")?.quotes).toBe(quotes);
    });
  });

  describe("subscribe()", () => {
    it("stops notifying after the returned unsubscribe runs", () => {
      const { store } = buildStore();
      const listener = jest.fn();
      const unsubscribe = store.subscribe(listener);

      unsubscribe();
      store.update("a", (draft) => ({ ...draft, input: "hello" }));

      expect(listener).not.toHaveBeenCalled();
    });
  });
});
