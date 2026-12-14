jest.mock("@/logger", () => ({ logError: jest.fn(), logInfo: jest.fn(), logWarn: jest.fn() }));
jest.mock("@/noteQuotes/NoteSelectionTooltip", () => ({
  showNoteSelectionTooltip: jest.fn(),
  showNoteQuoteForm: jest.fn(),
}));
jest.mock("@/selection/selectionWatcher", () => ({
  noteSelection: jest.fn(),
  watchNoteSelections: jest.fn(),
}));

import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { logError } from "@/logger";
import { NoteQuotes, type NoteQuotesHost } from "@/noteQuotes/NoteQuotes";
import { showNoteQuoteForm, showNoteSelectionTooltip } from "@/noteQuotes/NoteSelectionTooltip";
import { DEFAULT_SETTINGS } from "@/constants";
import {
  noteSelection,
  watchNoteSelections,
  type NoteSelection,
} from "@/selection/selectionWatcher";
import { settingsAtom, settingsStore } from "@/settings/model";
import type { EditorView } from "@codemirror/view";
import {
  Notice,
  type Command,
  type Editor,
  type MarkdownView,
  type Plugin,
  type WorkspaceLeaf,
} from "obsidian";

const ISSUE_1105 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1105";

function selectionIn(quickAskEditor: unknown): NoteSelection {
  const view = { containerEl: document.createElement("div") } as unknown as MarkdownView;
  return {
    view,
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
    editor: null,
    quickAsk: quickAskEditor ? { view, editor: quickAskEditor as EditorView } : null,
    clear: jest.fn(),
  };
}

function setUp(
  addQuotesToActiveChat: (...args: unknown[]) => Promise<void> = () => Promise.resolve()
) {
  const cleanups: Array<() => void> = [];
  const leaf = { id: "agent chat" } as unknown as WorkspaceLeaf;
  const revealLeaf = jest.fn();
  const addCommand = jest.fn<void, [Command]>();
  const plugin = {
    app: { workspace: { revealLeaf } },
    register: (cleanup: () => void) => cleanups.push(cleanup),
    addCommand,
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
  const noteQuotes = new NoteQuotes(plugin, manager, host);
  noteQuotes.start();
  const select = jest.mocked(watchNoteSelections).mock.lastCall![1];
  const actions = () => jest.mocked(showNoteSelectionTooltip).mock.lastCall![1];
  const form = () => jest.mocked(showNoteQuoteForm).mock.lastCall![1];
  const added = new Promise<void>((resolve) =>
    addQuotes.mockImplementation(async (...args) => {
      resolve();
      return addQuotesToActiveChat(...args);
    })
  );
  const contentDOM = document.createElement("div");
  const editor = { cm: { contentDOM } } as unknown as Editor;
  const runCommand = (checking: boolean) =>
    addCommand.mock.calls[0][0].editorCheckCallback!(checking, editor, {} as MarkdownView);
  return {
    plugin,
    noteQuotes,
    addCommand,
    contentDOM,
    editor,
    runCommand,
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

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 shows the tooltip at a note selection, and Add to chat clears the selection and adds its quotes to Agent Chat", async () => {
        const { select, actions, addQuotes, added } = setUp();
        const selection = selectionIn(null);

        select(selection);
        expect(showNoteSelectionTooltip).toHaveBeenCalledWith(
          selection.view.containerEl,
          expect.objectContaining({ anchor: selection.anchor, onQuickAsk: undefined })
        );
        actions().onAdd();
        await added;

        expect(selection.clear).toHaveBeenCalledTimes(1);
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

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1105 shows nothing for a note selection while the Note selection toolbar setting is off, and shows the toolbar again once it is back on, without a reload", () => {
        const { select } = setUp();

        settingsStore.set(settingsAtom, { ...DEFAULT_SETTINGS, noteSelectionToolbar: false });
        select(selectionIn(null));
        expect(showNoteSelectionTooltip).not.toHaveBeenCalled();

        settingsStore.set(settingsAtom, { ...DEFAULT_SETTINGS, noteSelectionToolbar: true });
        select(selectionIn(null));
        expect(showNoteSelectionTooltip).toHaveBeenCalledTimes(1);
      });

      it(`registers Add note selection to chat under the removed Add selection to chat context command's id, so hotkeys bound to it run the menu's Add to chat on the editor's note selection (${ISSUE_1105})`, async () => {
        const selection = selectionIn(null);
        jest.mocked(noteSelection).mockReturnValue(selection);
        const { plugin, addCommand, contentDOM, runCommand, addQuotes, added } = setUp();

        expect(addCommand.mock.calls[0][0]).toMatchObject({
          id: "add-selection-to-chat-context",
          name: "Add note selection to chat",
        });
        expect(runCommand(true)).toBe(true);
        expect(selection.clear).not.toHaveBeenCalled();
        expect(addQuotes).not.toHaveBeenCalled();

        expect(runCommand(false)).toBe(true);
        await added;
        expect(noteSelection).toHaveBeenLastCalledWith(plugin.app, contentDOM);
        expect(selection.clear).toHaveBeenCalledTimes(1);
        expect(addQuotes).toHaveBeenCalledWith(selection.quotes);
        expect(showNoteQuoteForm).toHaveBeenCalledWith(
          selection.view.containerEl,
          expect.objectContaining({ anchor: selection.anchor, quote: selection.quotes[0] })
        );
      });

      it(`makes Add note selection to chat unavailable when the editor holds no note selection (${ISSUE_1105})`, () => {
        jest.mocked(noteSelection).mockReturnValue(null);
        const { runCommand, addQuotes } = setUp();

        expect(runCommand(true)).toBe(false);
        expect(runCommand(false)).toBe(false);
        expect(addQuotes).not.toHaveBeenCalled();
      });
    });

    describe("addToChatAction()", () => {
      beforeEach(() => jest.clearAllMocks());

      it(`gives the editor's Copilot menu an Add to chat that clears the note selection, adds its quotes, and opens the comment form over the note, as the toolbar's Add to chat does (${ISSUE_1105})`, async () => {
        const selection = selectionIn(null);
        jest.mocked(noteSelection).mockReturnValue(selection);
        const { plugin, noteQuotes, editor, contentDOM, addQuotes, added } = setUp();

        noteQuotes.addToChatAction(editor)!();
        await added;

        expect(noteSelection).toHaveBeenCalledWith(plugin.app, contentDOM);
        expect(selection.clear).toHaveBeenCalledTimes(1);
        expect(addQuotes).toHaveBeenCalledWith(selection.quotes);
        expect(showNoteQuoteForm).toHaveBeenCalledWith(
          selection.view.containerEl,
          expect.objectContaining({ anchor: selection.anchor, quote: selection.quotes[0] })
        );
      });

      it(`leaves Add to chat out of the menu when the editor holds no note selection (${ISSUE_1105})`, () => {
        jest.mocked(noteSelection).mockReturnValue(null);
        const { noteQuotes, editor } = setUp();

        expect(noteQuotes.addToChatAction(editor)).toBeUndefined();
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
