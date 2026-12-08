jest.mock("obsidian", () => {
  const actual = jest.requireActual<Record<string, unknown>>("obsidian");
  const { StateField } =
    jest.requireActual<typeof import("@codemirror/state")>("@codemirror/state");
  return {
    ...actual,
    editorInfoField: StateField.define<unknown>({ create: () => null, update: (value) => value }),
    MarkdownView: class MarkdownView {},
  };
});

import {
  clearSelection,
  getSelectedTextContexts,
  type SelectionReport,
} from "@/selection/selectionStore";
import {
  editorSelectionReport,
  readingSelectionReport,
  watchNoteSelections,
  watchSelections,
  type NoteSelection,
} from "@/selection/selectionWatcher";
import {
  EditorSelection,
  EditorState,
  type Extension,
  type SelectionRange,
  type StateField,
} from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  editorInfoField,
  MarkdownView,
  type App,
  type MarkdownFileInfo,
  type Plugin,
} from "obsidian";

const ISSUE_597 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/597";
const ISSUE_794 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/794";
const ISSUE_1017 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1017";
const ISSUE_1080 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1080";
const ISSUE_1086 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1086";
const ISSUE_1100 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1100";

const research = { path: "Research.md", basename: "Research" };

function mainWindowWorkspace(popoutDocs: Document[] = []) {
  return {
    on: jest.fn(),
    onLayoutReady: (callback: () => void) => callback(),
    rootSplit: { doc: document },
    iterateAllLeaves: (visit: (leaf: unknown) => void) =>
      [document, ...popoutDocs].forEach((doc) => visit({ getContainer: () => ({ doc }) })),
  };
}

function workspaceBeforeLayout(popoutDocs: Document[]) {
  const loaded = mainWindowWorkspace(popoutDocs);
  const pending: Array<() => void> = [];
  const workspace = {
    ...loaded,
    onLayoutReady: (callback: () => void) => pending.push(callback),
    rootSplit: null as typeof loaded.rootSplit | null,
  };
  const loadLayout = () => {
    workspace.rootSplit = loaded.rootSplit;
    pending.forEach((callback) => callback());
  };
  return { app: { workspace } as unknown as App, loadLayout };
}

function readingNote(text: string, popoutDocs: Document[] = []) {
  const preview = document.createElement("div");
  preview.textContent = text;
  document.body.append(preview);
  const view = { file: research, getMode: () => "preview", previewMode: { containerEl: preview } };
  const app = {
    workspace: { ...mainWindowWorkspace(popoutDocs), getActiveViewOfType: () => view },
  } as unknown as App;
  return { preview, app };
}

function drawingSource(shapes: string) {
  const drawing = { path: "Flow.excalidraw.md", basename: "Flow.excalidraw" };
  return (): SelectionReport => ({
    location: drawing.path,
    key: `excalidraw:${drawing.path}:${shapes}`,
    context: {
      id: shapes,
      content: shapes,
      sourceType: "note",
      noteTitle: drawing.basename,
      notePath: drawing.path,
      startLine: 0,
      endLine: 0,
    },
  });
}

function selectText(node: Node, end: number): void {
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, end);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
}

function fakePlugin(app: App) {
  let extension: Extension | undefined;
  const cleanups: Array<() => void> = [];
  const plugin = {
    app,
    register: (cleanup: () => void) => cleanups.push(cleanup),
    registerEditorExtension: (value: Extension) => {
      extension = value;
    },
    registerDomEvent: (doc: Document, event: string, handler: EventListener) => {
      doc.addEventListener(event, handler);
      cleanups.push(() => doc.removeEventListener(event, handler));
    },
    registerEvent: jest.fn(),
  } as unknown as Plugin;
  return { plugin, extension: () => extension!, unload: () => cleanups.forEach((c) => c()) };
}

const CARET = { left: 40, right: 40, top: 100, bottom: 116 };

class TestDOMRect {
  constructor(
    readonly x = 0,
    readonly y = 0,
    readonly width = 0,
    readonly height = 0
  ) {}
  get left() {
    return this.x;
  }
  get top() {
    return this.y;
  }
}

function editingNote(text: string, ranges: SelectionRange[], { source = false } = {}) {
  const containerEl = document.createElement("div");
  document.body.append(containerEl);
  const cm = new EditorView({
    parent: containerEl,
    state: EditorState.create({
      doc: text,
      selection: EditorSelection.create(ranges),
      extensions: [EditorState.allowMultipleSelections.of(true)],
    }),
  });
  jest.spyOn(cm, "coordsAtPos").mockReturnValue(CARET);
  cm.focus();
  const view = {
    file: research,
    containerEl,
    editor: { cm },
    getMode: () => "source",
    getState: () => ({ mode: "source", source }),
  };
  const app = {
    workspace: { ...mainWindowWorkspace(), getActiveViewOfType: () => view },
  } as unknown as App;
  return { cm, view, app };
}

describe("selectionWatcher", () => {
  beforeEach(() => clearSelection());
  afterEach(() => {
    jest.restoreAllMocks();
    document.getSelection()!.removeAllRanges();
    document.body.replaceChildren();
  });

  describe("editorSelectionReport()", () => {
    it("reports the selected text with 1-based lines in order, whichever way it was dragged", () => {
      const report = editorSelectionReport({
        file: research,
        editor: {
          listSelections: () => [{ anchor: { line: 2, ch: 7 }, head: { line: 1, ch: 0 } }],
          getSelection: () => "An excerpt from the note.",
        },
      } as unknown as MarkdownFileInfo);

      expect(report).toMatchObject({
        location: "Research.md",
        key: "Research.md:2:7:1:0",
        context: {
          content: "An excerpt from the note.",
          sourceType: "note",
          notePath: "Research.md",
          startLine: 2,
          endLine: 3,
        },
      });
    });

    it("reports nothing selected in the note for a bare cursor", () => {
      const report = editorSelectionReport({
        file: research,
        editor: {
          listSelections: () => [{ anchor: { line: 0, ch: 4 }, head: { line: 0, ch: 4 } }],
          getSelection: () => "",
        },
      } as unknown as MarkdownFileInfo);

      expect(report).toEqual({
        location: "Research.md",
        context: null,
      });
    });
  });

  describe("readingSelectionReport()", () => {
    it(`reports rendered note text without source lines (${ISSUE_597})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      selectText(preview.firstChild!, 7);

      expect(readingSelectionReport(app, document)).toMatchObject({
        location: "Research.md",
        key: "preview:Research.md:Excerpt",
        context: { content: "Excerpt", startLine: 0, endLine: 0 },
      });
    });

    it(`reports nothing for a selection outside the rendered note, such as in chat (${ISSUE_597})`, () => {
      const { app } = readingNote("Excerpt from the note");
      const chat = document.createElement("div");
      chat.textContent = "Chat input";
      document.body.append(chat);
      selectText(chat.firstChild!, 4);

      expect(readingSelectionReport(app, document)).toBeNull();
    });
  });

  describe("watchSelections()", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it(`attaches Reading view text after the debounce even when chat takes the selection first, then clears it in the note (${ISSUE_597})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      const chat = document.createElement("div");
      chat.textContent = "Chat input";
      document.body.append(chat);
      const { plugin, unload } = fakePlugin(app);

      watchSelections(plugin);
      selectText(preview.firstChild!, 7);
      selectText(chat.firstChild!, 0);
      expect(getSelectedTextContexts()).toEqual([]);
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "Excerpt", notePath: "Research.md" }),
      ]);

      selectText(preview.firstChild!, 0);
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([]);
      unload();
    });

    it(`attaches and clears a note excerpt from the focused editor's own note after the debounce (${ISSUE_597})`, () => {
      const { plugin, extension, unload } = fakePlugin({
        workspace: mainWindowWorkspace(),
      } as unknown as App);
      watchSelections(plugin);
      const noteInfo = {
        file: research,
        editor: {
          listSelections: () => [
            {
              anchor: { line: 0, ch: cm.state.selection.main.anchor },
              head: { line: 0, ch: cm.state.selection.main.head },
            },
          ],
          getSelection: () =>
            cm.state.sliceDoc(cm.state.selection.main.from, cm.state.selection.main.to),
        },
      } as unknown as MarkdownFileInfo;
      const cm = new EditorView({
        doc: "Excerpt from the note",
        parent: document.body,
        extensions: [
          extension(),
          (editorInfoField as unknown as StateField<unknown>).init(() => noteInfo),
        ],
      });

      cm.focus();
      cm.dispatch({ selection: { anchor: 0, head: 3 } });
      cm.dispatch({ selection: { anchor: 0, head: 7 } });
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "Excerpt", notePath: "Research.md" }),
      ]);

      cm.dispatch({ selection: { anchor: 7 } });
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([]);
      cm.destroy();
      unload();
    });

    it(`reads an input source after a click or key press and attaches what it reports after the debounce (${ISSUE_794})`, () => {
      const { app } = readingNote("Unrelated");
      const { plugin, unload } = fakePlugin(app);
      const drawing = { path: "Flow.excalidraw.md", basename: "Flow.excalidraw" };
      let shapes = "box1 rectangle";
      const source = jest.fn(
        () => (): SelectionReport =>
          shapes
            ? {
                location: drawing.path,
                key: `excalidraw:${drawing.path}:${shapes}`,
                context: {
                  id: shapes,
                  content: shapes,
                  sourceType: "note",
                  noteTitle: drawing.basename,
                  notePath: drawing.path,
                  startLine: 0,
                  endLine: 0,
                },
              }
            : { location: drawing.path, context: null }
      );

      watchSelections(plugin, [source]);
      document.dispatchEvent(new Event("pointerup"));
      expect(getSelectedTextContexts()).toEqual([]);
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "box1 rectangle", notePath: drawing.path }),
      ]);

      shapes = "";
      document.dispatchEvent(new Event("keyup"));
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([]);
      expect(source).toHaveBeenCalledWith(app);
      unload();
    });

    it(`reads the input sources when an editor with no note of its own, such as a Canvas card's, changes its selection (${ISSUE_1086})`, () => {
      const { plugin, extension, unload } = fakePlugin({
        workspace: mainWindowWorkspace(),
      } as unknown as App);
      const board = { path: "Boards/Plan.canvas", basename: "Plan" };
      const source = jest.fn(
        () => (): SelectionReport => ({
          location: board.path,
          key: `canvas:${board.path}:First`,
          context: {
            id: "card",
            content: "First",
            sourceType: "note",
            noteTitle: board.basename,
            notePath: board.path,
            startLine: 0,
            endLine: 0,
          },
        })
      );
      watchSelections(plugin, [source]);
      const cardEditor = new EditorView({
        doc: "First idea",
        parent: document.body,
        extensions: [
          extension(),
          (editorInfoField as unknown as StateField<unknown>).init(() => ({ file: null })),
        ],
      });

      cardEditor.focus();
      cardEditor.dispatch({ selection: { anchor: 0, head: 5 } });
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "First", notePath: board.path }),
      ]);
      cardEditor.destroy();
      unload();
    });

    it(`reads clicks in the main window and in already-open popouts when another window was focused at load (${ISSUE_1017})`, () => {
      const settingsWindow = document.implementation.createHTMLDocument("Settings");
      const popout = document.implementation.createHTMLDocument("Popout");
      const { app } = readingNote("Unrelated", [popout]);
      const { plugin, unload } = fakePlugin(app);
      let source = drawingSource("box1 rectangle");
      const focusedAtLoad = window.activeDocument;
      window.activeDocument = settingsWindow;

      try {
        watchSelections(plugin, [() => source]);
      } finally {
        window.activeDocument = focusedAtLoad;
      }
      document.dispatchEvent(new Event("pointerup"));
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "box1 rectangle" }),
      ]);

      source = drawingSource("box2 ellipse");
      popout.dispatchEvent(new Event("pointerup"));
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "box2 ellipse" }),
      ]);
      unload();
    });

    it(`starts before the workspace layout exists and reads clicks in the main window and restored popouts once it loads (${ISSUE_1080})`, () => {
      const popout = document.implementation.createHTMLDocument("Popout");
      const { app, loadLayout } = workspaceBeforeLayout([popout]);
      const { plugin, unload } = fakePlugin(app);
      let source = drawingSource("box1 rectangle");

      watchSelections(plugin, [() => source]);
      loadLayout();
      document.dispatchEvent(new Event("pointerup"));
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "box1 rectangle" }),
      ]);

      source = drawingSource("box2 ellipse");
      popout.dispatchEvent(new Event("pointerup"));
      jest.advanceTimersByTime(500);
      expect(getSelectedTextContexts()).toEqual([
        expect.objectContaining({ content: "box2 ellipse" }),
      ]);
      unload();
    });

    it("ignores clicks and key presses while no input source has a selection to read", () => {
      const { app } = readingNote("Unrelated");
      const { plugin, unload } = fakePlugin(app);

      watchSelections(plugin, [() => null]);
      document.dispatchEvent(new Event("pointerup"));
      jest.advanceTimersByTime(500);

      expect(getSelectedTextContexts()).toEqual([]);
      unload();
    });

    it("drops a pending selection update when the plugin unloads", () => {
      const { preview, app } = readingNote("Excerpt from the note");
      const { plugin, unload } = fakePlugin(app);

      watchSelections(plugin);
      selectText(preview.firstChild!, 12);
      unload();
      jest.advanceTimersByTime(500);

      expect(getSelectedTextContexts()).toEqual([]);
    });
  });

  describe("watchNoteSelections()", () => {
    beforeAll(() => {
      window.DOMRect ??= TestDOMRect as unknown as typeof DOMRect;
    });
    const readingCaret = { left: 70, top: 20, width: 0, height: 16 };
    beforeEach(() => {
      Range.prototype.getClientRects = () => [readingCaret] as unknown as DOMRectList;
    });
    afterEach(() => {
      delete (Range.prototype as Partial<Range>).getClientRects;
    });

    const LINES = "Intro line\nSecond line here\nThird line\nFourth line";

    it(`offers one quote per range of a multi-cursor selection, in document order with 1-based lines, plus Quick Ask in live preview, once the mouse is released (${ISSUE_1100})`, () => {
      const { cm, view, app } = editingNote(LINES, [
        EditorSelection.range(28, 38),
        EditorSelection.range(0, 5),
      ]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).toHaveBeenCalledTimes(1);
      const [selection] = onSelect.mock.calls[0];
      expect(selection.quotes).toEqual([
        expect.objectContaining({
          content: "Intro",
          sourceType: "note",
          quoted: true,
          noteTitle: "Research",
          notePath: "Research.md",
          startLine: 1,
          endLine: 1,
        }),
        expect.objectContaining({ content: "Third line", startLine: 3, endLine: 3 }),
      ]);
      expect(selection.quotes[0].id).not.toEqual(selection.quotes[1].id);
      expect(selection.view).toBe(view);
      expect(selection.quickAskEditor).toBe(cm);
      expect(selection.anchor()).toMatchObject({ left: 40, top: 100, width: 0, height: 16 });
      expect(cm.coordsAtPos).toHaveBeenCalledWith(cm.state.selection.main.head);
      cm.destroy();
      unload();
    });

    it(`reads the selection end's position each time it is asked, so what is placed there follows the passage when the note view resizes, as when Add to chat opens the sidebar (${ISSUE_1100})`, () => {
      const { cm, app } = editingNote(LINES, [EditorSelection.range(0, 5)]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      const [selection] = onSelect.mock.calls[0];

      jest.mocked(cm.coordsAtPos).mockReturnValue({ left: 12, right: 12, top: 140, bottom: 156 });

      expect(selection.anchor()).toMatchObject({ left: 12, top: 140, width: 0, height: 16 });
      cm.destroy();
      unload();
    });

    it(`offers the selection without Quick Ask in source mode, where Quick Ask cannot run (${ISSUE_1100})`, () => {
      const { cm, app } = editingNote(LINES, [EditorSelection.range(11, 17)], { source: true });
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          quotes: [expect.objectContaining({ content: "Second", startLine: 2, endLine: 2 })],
          quickAskEditor: null,
        })
      );
      cm.destroy();
      unload();
    });

    it(`offers nothing when a right-click releases over the selection, leaving the editor's context menu alone (${ISSUE_1100})`, () => {
      const { cm, app } = editingNote(LINES, [EditorSelection.range(0, 10)]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 2 }));

      expect(onSelect).not.toHaveBeenCalled();
      cm.destroy();
      unload();
    });

    it(`offers nothing for a selection made with Shift+Arrow, so only mouse selections show the tooltip (${ISSUE_1100})`, () => {
      const { cm, app } = editingNote(LINES, [EditorSelection.range(0, 10)]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(
        new KeyboardEvent("keyup", { key: "ArrowRight", shiftKey: true, bubbles: true })
      );
      cm.contentDOM.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", bubbles: true }));

      expect(onSelect).not.toHaveBeenCalled();
      cm.destroy();
      unload();
    });

    it(`offers text selected in reading view without source lines or Quick Ask, placed at the selection's end (${ISSUE_1100})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      Object.assign(app.workspace.getActiveViewOfType(MarkdownView)!, { containerEl: preview });
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      selectText(preview.firstChild!, 7);
      preview.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          quotes: [
            expect.objectContaining({
              content: "Excerpt",
              quoted: true,
              notePath: "Research.md",
              startLine: 0,
              endLine: 0,
            }),
          ],
          quickAskEditor: null,
        })
      );
      expect(onSelect.mock.calls[0][0].anchor()).toBe(readingCaret);
      unload();
    });

    it(`places the tooltip over the whole reading view selection when its end has no caret box, as after a triple-click ends it at a paragraph boundary (${ISSUE_1100})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      Object.assign(app.workspace.getActiveViewOfType(MarkdownView)!, { containerEl: preview });
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      const paragraphBox = { left: 10, top: 20, width: 300, height: 48 };
      Range.prototype.getClientRects = function (this: Range) {
        return (this.collapsed ? [] : [paragraphBox]) as unknown as DOMRectList;
      };
      Range.prototype.getBoundingClientRect = () => paragraphBox as DOMRect;

      watchNoteSelections(plugin, onSelect);
      selectText(preview.firstChild!, 7);
      preview.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect.mock.calls[0][0].anchor()).toBe(paragraphBox);
      delete (Range.prototype as Partial<Range>).getBoundingClientRect;
      unload();
    });

    it(`offers nothing for a bare cursor, a whitespace-only selection, or a release outside the note such as on the tooltip itself (${ISSUE_1100})`, () => {
      const { cm, app } = editingNote("Intro   line", [EditorSelection.cursor(3)]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      watchNoteSelections(plugin, onSelect);

      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      cm.dispatch({ selection: { anchor: 5, head: 8 } });
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      cm.dispatch({ selection: { anchor: 0, head: 5 } });
      document.body.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).not.toHaveBeenCalled();
      cm.destroy();
      unload();
    });

    it(`offers nothing in a Canvas card's text, which belongs to no Markdown view (${ISSUE_1100})`, () => {
      const card = document.createElement("div");
      card.textContent = "First idea";
      document.body.append(card);
      const app = {
        workspace: { ...mainWindowWorkspace(), getActiveViewOfType: () => null },
      } as unknown as App;
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      selectText(card.firstChild!, 5);
      card.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).not.toHaveBeenCalled();
      unload();
    });

    it(`collapses a multi-cursor editor selection to one cursor at the main selection's end when cleared (${ISSUE_1100})`, () => {
      const { cm, app } = editingNote(LINES, [
        EditorSelection.range(0, 5),
        EditorSelection.range(28, 38),
      ]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      onSelect.mock.calls[0][0].clear();

      expect(cm.state.selection.ranges).toHaveLength(1);
      expect(cm.state.selection.main.empty).toBe(true);
      expect(cm.state.selection.main.head).toBe(5);
      cm.destroy();
      unload();
    });

    it(`drops the reading view selection when cleared (${ISSUE_1100})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      Object.assign(app.workspace.getActiveViewOfType(MarkdownView)!, { containerEl: preview });
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      watchNoteSelections(plugin, onSelect);
      selectText(preview.firstChild!, 7);
      preview.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      onSelect.mock.calls[0][0].clear();

      expect(document.getSelection()!.rangeCount).toBe(0);
      unload();
    });
  });
});
