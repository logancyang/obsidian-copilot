jest.mock("@/logger", () => ({ logError: jest.fn(), logInfo: jest.fn(), logWarn: jest.fn() }));
jest.mock("@/noteQuotes/NoteSelectionTooltip", () => ({
  showNoteSelectionTooltip: jest.fn(),
  showNoteQuoteForm: jest.fn(),
}));
jest.mock("@/selection/selectionWatcher", () => ({ watchNoteSelections: jest.fn() }));

import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { logError } from "@/logger";
import { NoteQuotes, type NoteQuotesHost } from "@/noteQuotes/NoteQuotes";
import { showNoteQuoteForm, showNoteSelectionTooltip } from "@/noteQuotes/NoteSelectionTooltip";
import { getSelectedTextContexts, reportSelection } from "@/selection/selectionStore";
import { watchNoteSelections, type NoteSelection } from "@/selection/selectionWatcher";
import { Notice, type Plugin, type WorkspaceLeaf } from "obsidian";

function selectionIn(quickAskEditor: unknown): NoteSelection {
  const containerEl = document.createElement("div");
  return {
    view: { containerEl } as unknown as NoteSelection["view"],
    quotes: [
      {
        id: "q1",
        sourceType: "note",
        quoted: true,
        content: "Intro",
        noteTitle: "Research",
        notePath: "Research.md",
        startLine: 1,
        endLine: 1,
      },
    ],
    anchor: () => ({ left: 40, top: 100 }) as DOMRect,
    quickAskEditor: quickAskEditor as NoteSelection["quickAskEditor"],
    clear: jest.fn(),
  };
}

function setUp(
  addQuotesToActiveChat: (...args: unknown[]) => Promise<void> = () => Promise.resolve()
) {
  const cleanups: Array<() => void> = [];
  const leaf = { id: "agent chat" } as unknown as WorkspaceLeaf;
  const revealLeaf = jest.fn();
  const plugin = {
    app: { workspace: { revealLeaf } },
    register: (cleanup: () => void) => cleanups.push(cleanup),
  } as unknown as Plugin;
  const editQuote = jest.fn<void, Parameters<AgentSessionManager["editQuote"]>>();
  const addQuotes = jest.fn(addQuotesToActiveChat);
  const manager = { addQuotesToActiveChat: addQuotes, editQuote } as unknown as AgentSessionManager;
  const host = {
    openChatView: jest.fn<ReturnType<NoteQuotesHost["openChatView"]>, [boolean]>(async () => leaf),
    quickAsk: jest.fn(),
  };
  jest.mocked(showNoteSelectionTooltip).mockImplementation(() => jest.fn());
  jest.mocked(showNoteQuoteForm).mockImplementation(() => jest.fn());
  new NoteQuotes(plugin, manager, host).start();
  const select = jest.mocked(watchNoteSelections).mock.lastCall![1];
  const actions = () => jest.mocked(showNoteSelectionTooltip).mock.lastCall![1];
  const form = () => jest.mocked(showNoteQuoteForm).mock.lastCall![1];
  const added = new Promise<void>((resolve) =>
    addQuotes.mockImplementation(async (...args) => {
      resolve();
      return addQuotesToActiveChat(...args);
    })
  );
  return {
    leaf,
    revealLeaf,
    host,
    addQuotes,
    added,
    select,
    actions,
    form,
    editQuote,
    unload: () => cleanups.forEach((cleanup) => cleanup()),
  };
}

describe("NoteQuotes", () => {
  describe("NoteQuotes", () => {
    describe("start()", () => {
      beforeEach(() => jest.clearAllMocks());

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 shows the tooltip at a note selection, and Add to chat clears the selection, drops its auto-attached excerpt, and adds its quotes to Agent Chat", async () => {
        const { select, actions, addQuotes, added } = setUp();
        const selection = selectionIn(null);
        reportSelection({
          location: "Research.md",
          key: "Research.md:0:0:0:5",
          context: { ...selection.quotes[0], quoted: undefined },
        });

        select(selection);
        expect(showNoteSelectionTooltip).toHaveBeenCalledWith(
          selection.view.containerEl,
          expect.objectContaining({ anchor: selection.anchor, onQuickAsk: undefined })
        );
        actions().onAdd();
        await added;

        expect(selection.clear).toHaveBeenCalledTimes(1);
        expect(getSelectedTextContexts()).toEqual([]);
        expect(addQuotes).toHaveBeenCalledWith(selection.quotes);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 opens Agent Chat without making it the active tab, whose composer would take focus from the note's comment form, and reveals it so a collapsed sidebar expands before adding the quotes", async () => {
        const { leaf, revealLeaf, host, select, actions, added } = setUp();

        select(selectionIn(null));
        actions().onAdd();
        await added;

        expect(host.openChatView).toHaveBeenCalledWith(false);
        expect(revealLeaf).toHaveBeenCalledWith(leaf);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 reports a failed addition without throwing", async () => {
        const failure = new Error("backend missing");
        const { select, actions } = setUp(() => Promise.reject(failure));
        const reported = new Promise<void>((resolve) =>
          jest.mocked(logError).mockImplementation(() => resolve())
        );

        select(selectionIn(null));
        actions().onAdd();
        await reported;

        expect(logError).toHaveBeenCalledWith("Failed to add a selection to Agent Chat.", failure);
        expect(Notice).toHaveBeenCalledWith(
          "Could not add the selection to the chat. Check the Copilot log."
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 opens the newest quote's comment form over the note where the tooltip was, and saves its comment onto that quote once the chat holds it", async () => {
        let finishAdding: () => void = () => {};
        const adding = new Promise<void>((resolve) => (finishAdding = resolve));
        const { select, actions, form, editQuote } = setUp(() => adding);
        const selection = selectionIn(null);
        const newest = { ...selection.quotes[0], id: "q2", content: "Third line" };
        selection.quotes.push(newest);

        select(selection);
        actions().onAdd();
        expect(showNoteQuoteForm).toHaveBeenCalledWith(
          selection.view.containerEl,
          expect.objectContaining({ anchor: selection.anchor, quote: newest })
        );
        const edited = new Promise<void>((resolve) =>
          editQuote.mockImplementation(() => resolve())
        );
        form().onSubmit("Move this to Tuesday");
        expect(editQuote).not.toHaveBeenCalled();
        finishAdding();
        await edited;

        expect(editQuote).toHaveBeenCalledWith("q2", expect.any(Function));
        const edit = editQuote.mock.lastCall![1];
        expect(edit(newest)).toEqual({ ...newest, comment: "Move this to Tuesday" });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 removes the quote from the chat when its note comment form deletes it", async () => {
        const { select, actions, form, editQuote } = setUp();
        const selection = selectionIn(null);
        select(selection);
        actions().onAdd();

        const edited = new Promise<void>((resolve) =>
          editQuote.mockImplementation(() => resolve())
        );
        form().onDelete();
        await edited;

        expect(editQuote).toHaveBeenCalledWith("q1", expect.any(Function));
        expect(editQuote.mock.lastCall![1](selection.quotes[0])).toBeNull();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 offers Quick Ask where the selection's editor can open it, opening it there", () => {
        const { host, select, actions } = setUp();
        const editor = { id: "live preview editor" };
        const selection = selectionIn(editor);

        select(selection);
        actions().onQuickAsk!();

        expect(host.quickAsk).toHaveBeenCalledWith(selection.view, editor);
        expect(selection.clear).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 closes the previous tooltip when a new selection shows one, and the last one when the plugin unloads", () => {
        const { select, unload } = setUp();
        select(selectionIn(null));
        const [first] = jest.mocked(showNoteSelectionTooltip).mock.results;

        select(selectionIn(null));
        const [, second] = jest.mocked(showNoteSelectionTooltip).mock.results;
        expect(first.value).toHaveBeenCalledTimes(1);
        expect(second.value).not.toHaveBeenCalled();

        unload();
        expect(second.value).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 closes an open note comment form when a new selection shows the tooltip, and when the plugin unloads", () => {
        const { select, actions, unload } = setUp();
        select(selectionIn(null));
        actions().onAdd();
        const [first] = jest.mocked(showNoteQuoteForm).mock.results;

        select(selectionIn(null));
        expect(first.value).toHaveBeenCalledTimes(1);
        actions().onAdd();
        const [, second] = jest.mocked(showNoteQuoteForm).mock.results;

        unload();
        expect(second.value).toHaveBeenCalledTimes(1);
      });
    });

    describe("highlightSource()", () => {
      const quote = {
        id: "q1",
        sourceType: "note" as const,
        quoted: true as const,
        content: "Intro",
        noteTitle: "Research",
        notePath: "Research.md",
        startLine: 1,
        endLine: 1,
      };

      function sourceFor(activeChatInputId: string | null) {
        const chatListeners = new Set<() => void>();
        const draftListeners = new Set<() => void>();
        const drafts = new Map([["chat-a", { quotes: [quote] }]]);
        const editQuote = jest.fn<void, Parameters<AgentSessionManager["editQuote"]>>();
        const manager = {
          getActiveSession: () => (activeChatInputId ? { chatInputId: activeChatInputId } : null),
          subscribe: (listener: () => void) => {
            chatListeners.add(listener);
            return () => chatListeners.delete(listener);
          },
          drafts: {
            get: (id: string) => drafts.get(id),
            subscribe: (listener: () => void) => {
              draftListeners.add(listener);
              return () => draftListeners.delete(listener);
            },
          },
          editQuote,
        } as unknown as AgentSessionManager;
        const plugin = { app: {} } as Plugin;
        const host = { openChatView: jest.fn(), quickAsk: jest.fn() };
        jest.mocked(showNoteQuoteForm).mockImplementation(() => jest.fn());
        const source = new NoteQuotes(plugin, manager, host).highlightSource();
        return { source, chatListeners, draftListeners, editQuote };
      }

      beforeEach(() => jest.clearAllMocks());

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1101 highlights the quotes of the chat that Add to chat adds to, refreshing when the chat or its draft changes", () => {
        const { source, chatListeners, draftListeners } = sourceFor("chat-a");
        const listener = jest.fn();

        expect(source.quotes()).toEqual([quote]);
        const unsubscribe = source.subscribe(listener);
        chatListeners.forEach((notify) => notify());
        draftListeners.forEach((notify) => notify());
        expect(listener).toHaveBeenCalledTimes(2);

        unsubscribe();
        expect(chatListeners.size + draftListeners.size).toBe(0);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1101 highlights nothing while no chat is active", () => {
        const { source } = sourceFor(null);

        expect(source.quotes()).toBeUndefined();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1101 opens a clicked highlight's comment form over the note at the highlight, saving its comment onto that quote", async () => {
        const { source, editQuote } = sourceFor("chat-a");
        const noteEl = document.createElement("div");
        const anchor = () => ({ left: 40, top: 100 }) as DOMRect;
        const edited = new Promise<void>((resolve) =>
          editQuote.mockImplementation(() => resolve())
        );

        source.open(quote, noteEl, anchor);
        expect(showNoteQuoteForm).toHaveBeenCalledWith(
          noteEl,
          expect.objectContaining({ anchor, quote })
        );
        jest.mocked(showNoteQuoteForm).mock.lastCall![1].onSubmit("Shorten this");
        await edited;

        expect(editQuote).toHaveBeenCalledWith("q1", expect.any(Function));
        expect(editQuote.mock.lastCall![1](quote)).toEqual({ ...quote, comment: "Shorten this" });
      });
    });
  });
});
