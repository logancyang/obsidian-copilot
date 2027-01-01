jest.mock("obsidian", () => {
  class FileView {}
  const actual = jest.requireActual<Record<string, unknown>>("obsidian");
  const { StateField } =
    jest.requireActual<typeof import("@codemirror/state")>("@codemirror/state");
  return {
    ...actual,
    editorInfoField: StateField.define<unknown>({ create: () => null, update: (value) => value }),
    FileView,
    MarkdownView: class MarkdownView extends FileView {},
  };
});

import {
  clearSelection,
  getSelectedTextContexts,
  type SelectionReport,
} from "@/selection/selectionStore";
import {
  noteSelection,
  watchNoteSelections,
  watchSelections,
  type NoteSelection,
} from "@/selection/selectionWatcher";
import {
  EditorSelection,
  EditorState,
  type Extension,
  StateEffect,
  type SelectionRange,
  type StateField,
} from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { editorInfoField, FileView, MarkdownView, Platform, type App, type Plugin } from "obsidian";
import { installDOMRect } from "@/selection/testing/domRect";

const ISSUE_597 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/597";
const ISSUE_794 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/794";
const ISSUE_1017 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1017";
const ISSUE_1080 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1080";
const ISSUE_1086 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1086";
const ISSUE_1100 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1100";
const ISSUE_1102 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1102";
const ISSUE_1105 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1105";
const ISSUE_1120 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1120";
const ISSUE_1126 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1126";
const ISSUE_1150 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1150";
const ISSUE_1127 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1127";
const ISSUE_1179 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1179";
const ISSUE_1128 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1128";

const research = { path: "Research.md", basename: "Research" };

function mainWindowWorkspace(popoutDocs: Document[] = []) {
  return {
    on: jest.fn(),
    onLayoutReady: (callback: () => void) => callback(),
    rootSplit: { doc: document },
    // Like Obsidian, a truthy return stops the scan of that leaf's split. https://github.com/Brevilabs/obsidian-copilot-private/issues/1120
    iterateAllLeaves: (visit: (leaf: unknown) => unknown) =>
      [[document], popoutDocs].forEach((split) =>
        split.some((doc) => visit({ getContainer: () => ({ doc }) }))
      ),
  };
}

type ViewClass = abstract new (...args: never[]) => object;

function viewOf<Fields extends object>(type: ViewClass, fields: Fields): Fields {
  return Object.assign(Object.create(type.prototype as object) as object, fields);
}

function activeViewOfType(view: object) {
  return (type: ViewClass) => (view instanceof type ? view : null);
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
  const view = viewOf(MarkdownView, {
    file: research,
    editor: {},
    getMode: () => "preview",
    previewMode: { containerEl: preview },
  });
  const app = {
    workspace: { ...mainWindowWorkspace(popoutDocs), getActiveViewOfType: activeViewOfType(view) },
  } as unknown as App;
  return { preview, app };
}

function openFileView(text: string, viewType: string) {
  const page = document.createElement("div");
  page.textContent = text;
  document.body.append(page);
  const view = viewOf(FileView, {
    file: { path: "Papers/Attention.pdf", basename: "Attention" },
    containerEl: page,
    contentEl: page,
    getViewType: () => viewType,
  });
  const app = {
    workspace: { ...mainWindowWorkspace(), getActiveViewOfType: activeViewOfType(view) },
  } as unknown as App;
  return { page, app };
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
  let extension: Extension = [];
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
  return { plugin, extension: () => extension, unload: () => cleanups.forEach((c) => c()) };
}

const CARET = { left: 40, right: 40, top: 100, bottom: 116 };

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
  const view = viewOf(MarkdownView, {
    file: research,
    containerEl,
    editor: { cm },
    getMode: () => "source",
    getState: () => ({ mode: "source", source }),
  });
  const app = {
    workspace: { ...mainWindowWorkspace(), getActiveViewOfType: activeViewOfType(view) },
  } as unknown as App;
  return { cm, view, app };
}

function codeMirrorFileView(text: string, ranges: SelectionRange[]) {
  const containerEl = document.createElement("div");
  document.body.append(containerEl);
  const view = viewOf(FileView, {
    file: { path: "Papers/Paper.tex", basename: "Paper" },
    containerEl,
    getViewType: () => "code-editor",
  });
  const app = {
    workspace: { ...mainWindowWorkspace(), getActiveViewOfType: activeViewOfType(view) },
  } as unknown as App;
  const cm = new EditorView({
    parent: view.containerEl.appendChild(document.createElement("div")),
    state: EditorState.create({
      doc: text,
      selection: EditorSelection.create(ranges),
      extensions: [EditorState.allowMultipleSelections.of(true)],
    }),
  });
  jest.spyOn(cm, "coordsAtPos").mockReturnValue(CARET);
  cm.focus();
  return { cm, view, app };
}

describe("selectionWatcher", () => {
  beforeEach(() => clearSelection());
  afterEach(() => {
    jest.restoreAllMocks();
    document.getSelection()!.removeAllRanges();
    document.body.replaceChildren();
  });

  describe("watchSelections()", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it(`attaches nothing for text selected in reading view, which Add to chat adds instead (${ISSUE_1102})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      const { plugin, unload } = fakePlugin(app);

      watchSelections(plugin);
      selectText(preview.firstChild!, 7);
      jest.advanceTimersByTime(500);

      expect(getSelectedTextContexts()).toEqual([]);
      unload();
    });

    it(`attaches nothing for text selected in a note's editor, which Add to chat adds instead (${ISSUE_1102})`, () => {
      const { plugin, extension, unload } = fakePlugin({
        workspace: mainWindowWorkspace(),
      } as unknown as App);
      const source = jest.fn(() => null);
      watchSelections(plugin, [source]);
      const noteInfo = {
        file: research,
        editor: {
          listSelections: () => [{ anchor: { line: 0, ch: 0 }, head: { line: 0, ch: 7 } }],
          getSelection: () => "Excerpt",
        },
      };
      const noteEditor = new EditorView({
        doc: "Excerpt from the note",
        parent: document.body,
        extensions: [
          extension(),
          (editorInfoField as unknown as StateField<unknown>).init(() => noteInfo),
        ],
      });

      noteEditor.focus();
      noteEditor.dispatch({ selection: { anchor: 0, head: 7 } });
      jest.advanceTimersByTime(500);

      expect(getSelectedTextContexts()).toEqual([]);
      expect(source).not.toHaveBeenCalled();
      noteEditor.destroy();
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

    it(`reads clicks in every popout already open when the layout loads, not only the first (${ISSUE_1120})`, () => {
      const popouts = ["Popout 1", "Popout 2"].map((title) =>
        document.implementation.createHTMLDocument(title)
      );
      const { app, loadLayout } = workspaceBeforeLayout(popouts);
      const { plugin, unload } = fakePlugin(app);
      let source = drawingSource("box1 rectangle");

      watchSelections(plugin, [() => source]);
      loadLayout();
      for (const [index, popout] of popouts.entries()) {
        source = drawingSource(`box${index + 1} in ${popout.title}`);
        popout.dispatchEvent(new Event("pointerup"));
        jest.advanceTimersByTime(500);
        expect(getSelectedTextContexts()).toEqual([
          expect.objectContaining({ content: `box${index + 1} in ${popout.title}` }),
        ]);
      }
      unload();
    });

    it(`attaches no listeners when the plugin unloads before the layout loads, as after a failed start (${ISSUE_1120})`, () => {
      const popout = document.implementation.createHTMLDocument("Popout");
      const { app, loadLayout } = workspaceBeforeLayout([popout]);
      const { plugin, unload } = fakePlugin(app);
      const source = jest.fn(() => drawingSource("box1 rectangle"));

      watchSelections(plugin, [source]);
      unload();
      loadLayout();
      document.dispatchEvent(new Event("pointerup"));
      popout.dispatchEvent(new Event("keyup"));
      jest.advanceTimersByTime(500);

      expect(source).not.toHaveBeenCalled();
      expect(getSelectedTextContexts()).toEqual([]);
      expect(app.workspace.on).not.toHaveBeenCalled();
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

    describe("on mobile, where notes have no Add to chat", () => {
      beforeEach(() => {
        jest.replaceProperty(Platform, "isMobile", true);
      });

      function openChat(): HTMLElement {
        const chat = document.createElement("div");
        chat.tabIndex = 0;
        chat.textContent = "Chat input";
        document.body.append(chat);
        return chat;
      }

      it(`attaches text selected in a note's editor with its lines, keeps it when the chat takes focus, and drops it once the note's selection is cleared (${ISSUE_1179})`, () => {
        const { cm, app } = editingNote("First line\nSecond line", [EditorSelection.range(0, 5)]);
        const chat = openChat();
        const { plugin, unload } = fakePlugin(app);

        watchSelections(plugin);
        cm.dispatch({ selection: { anchor: 16, head: 0 } });
        document.dispatchEvent(new Event("selectionchange"));
        chat.focus();
        selectText(chat.firstChild!, 0);
        jest.advanceTimersByTime(500);
        expect(getSelectedTextContexts()).toEqual([
          expect.objectContaining({
            content: "First line\nSecon",
            sourceType: "note",
            notePath: "Research.md",
            startLine: 1,
            endLine: 2,
          }),
        ]);

        cm.focus();
        cm.dispatch({ selection: { anchor: 0 } });
        document.dispatchEvent(new Event("selectionchange"));
        jest.advanceTimersByTime(500);
        expect(getSelectedTextContexts()).toEqual([]);
        cm.destroy();
        unload();
      });

      it(`attaches reading view text without lines, keeps it when the chat takes the selection, and drops it once the note's selection is cleared (${ISSUE_1179})`, () => {
        const { preview, app } = readingNote("Excerpt from the note");
        const chat = openChat();
        const { plugin, unload } = fakePlugin(app);

        watchSelections(plugin);
        selectText(preview.firstChild!, 7);
        selectText(chat.firstChild!, 0);
        jest.advanceTimersByTime(500);
        expect(getSelectedTextContexts()).toEqual([
          expect.objectContaining({ content: "Excerpt", notePath: "Research.md", startLine: 0 }),
        ]);

        selectText(preview.firstChild!, 0);
        jest.advanceTimersByTime(500);
        expect(getSelectedTextContexts()).toEqual([]);
        unload();
      });

      it(`attaches text selected in a PDF (${ISSUE_1179})`, () => {
        const { page, app } = openFileView("Attention is all you need", "pdf");
        const { plugin, unload } = fakePlugin(app);

        watchSelections(plugin);
        selectText(page.firstChild!, 9);
        jest.advanceTimersByTime(500);

        expect(getSelectedTextContexts()).toEqual([
          expect.objectContaining({ content: "Attention", notePath: "Papers/Attention.pdf" }),
        ]);
        unload();
      });

      it(`attaches nothing for text selected in other views, such as a Canvas (${ISSUE_1179})`, () => {
        const { page, app } = openFileView("Card text", "canvas");
        const { plugin, unload } = fakePlugin(app);

        watchSelections(plugin);
        selectText(page.firstChild!, 4);
        jest.advanceTimersByTime(500);

        expect(getSelectedTextContexts()).toEqual([]);
        unload();
      });
    });

    it("drops a pending selection update when the plugin unloads", () => {
      const { app } = readingNote("Unrelated");
      const { plugin, unload } = fakePlugin(app);

      watchSelections(plugin, [() => drawingSource("box1 rectangle")]);
      document.dispatchEvent(new Event("pointerup"));
      unload();
      jest.advanceTimersByTime(500);

      expect(getSelectedTextContexts()).toEqual([]);
    });
  });

  describe("noteSelection()", () => {
    beforeAll(installDOMRect);

    it(`reads the selection of the note editor holding the given element, as the right-click menu does (${ISSUE_1105})`, () => {
      const { cm, view, app } = editingNote("Intro line\nSecond line", [
        EditorSelection.range(11, 17),
      ]);

      const selection = noteSelection(app, cm.contentDOM);

      expect(selection?.view).toBe(view);
      expect(selection?.quotes).toEqual([
        expect.objectContaining({
          content: "Second",
          notePath: "Research.md",
          startLine: 2,
          endLine: 2,
        }),
      ]);
      cm.destroy();
    });

    it(`reads the selection of a note editor that lost focus, as to the command palette running Add note selection to chat (${ISSUE_1105})`, () => {
      const { cm, app } = editingNote("Intro line\nSecond line", [EditorSelection.range(11, 17)]);
      const palette = document.body.appendChild(document.createElement("input"));
      palette.focus();

      expect(cm.hasFocus).toBe(false);
      expect(noteSelection(app, cm.contentDOM)?.quotes).toEqual([
        expect.objectContaining({ content: "Second", startLine: 2, endLine: 2 }),
      ]);
      cm.destroy();
    });

    it(`reads nothing for an element outside the active note, such as a Canvas card's editor (${ISSUE_1105})`, () => {
      const { cm, app } = editingNote("Intro line", [EditorSelection.range(0, 5)]);
      const card = document.createElement("div");
      document.body.append(card);

      expect(noteSelection(app, card)?.quotes).toBeUndefined();
      cm.destroy();
    });
  });

  describe("watchNoteSelections()", () => {
    beforeAll(() => {
      installDOMRect();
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
      expect(selection.quickAsk).toEqual({ view, editor: cm });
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
          quickAsk: null,
        })
      );
      cm.destroy();
      unload();
    });

    it(`offers text selected in another plugin's CodeMirror editor for a file, such as a LaTeX file, as quotes of that file with 1-based lines and no Quick Ask, placed at the selection's end (${ISSUE_1127})`, () => {
      const { cm, view, app } = codeMirrorFileView(
        "\\section{Intro}\nEnergy is $E = mc^2$.\nThird line",
        [EditorSelection.range(16, 37)]
      );
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).toHaveBeenCalledTimes(1);
      const [selection] = onSelect.mock.calls[0];
      expect(selection.view).toBe(view);
      expect(selection.quotes).toEqual([
        expect.objectContaining({
          content: "Energy is $E = mc^2$.",
          sourceType: "note",
          quoted: true,
          noteTitle: "Paper",
          notePath: "Papers/Paper.tex",
          startLine: 2,
          endLine: 2,
        }),
      ]);
      expect(selection.quickAsk).toBeNull();
      expect(selection.anchor()).toMatchObject({ left: 40, top: 100, width: 0, height: 16 });
      expect(cm.coordsAtPos).toHaveBeenCalledWith(37);

      selection.clear();

      expect(cm.state.selection.main.empty).toBe(true);
      expect(cm.state.selection.main.head).toBe(37);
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
          quickAsk: null,
        })
      );
      expect(onSelect.mock.calls[0][0].anchor()).toBe(readingCaret);
      unload();
    });

    it(`offers nothing for a reading view selection that runs outside the rendered note, such as into chat (${ISSUE_597})`, () => {
      const { preview, app } = readingNote("Excerpt from the note");
      Object.assign(app.workspace.getActiveViewOfType(MarkdownView)!, { containerEl: preview });
      const chat = document.createElement("div");
      chat.textContent = "Chat input";
      document.body.append(chat);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      const range = document.createRange();
      range.setStart(preview.firstChild!, 0);
      range.setEnd(chat.firstChild!, 4);
      document.getSelection()!.addRange(range);
      preview.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).not.toHaveBeenCalled();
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

    it(`offers nothing when the mouse is released in a note whose editor does not have focus, unlike the palette command (${ISSUE_1105})`, () => {
      const { cm, app } = editingNote("Intro line", [EditorSelection.range(0, 5)]);
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      watchNoteSelections(plugin, onSelect);

      document.body.appendChild(document.createElement("button")).focus();
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).not.toHaveBeenCalled();
      cm.destroy();
      unload();
    });

    const TABLE = "Intro\n\n| Fruit | Notes |\n| --- | --- |\n| Apple | Crisp and sweet |";
    const CELL_CARET = { left: 300, right: 300, top: 220, bottom: 236 };

    function liveTable(initial: SelectionRange) {
      const note = editingNote(TABLE, [initial]);
      const { plugin, extension, unload } = fakePlugin(note.app);
      const onSelect = jest.fn<void, [NoteSelection]>();
      watchNoteSelections(plugin, onSelect);
      note.cm.dispatch({ effects: StateEffect.appendConfig.of(extension()) });
      const table = note.cm.dom.appendChild(document.createElement("table"));
      table.tabIndex = -1;
      const renderedCell = table.appendChild(document.createElement("td"));
      renderedCell.textContent = "Crisp and sweet";
      const releaseInRenderedCell = () => {
        table.focus();
        renderedCell.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      };
      const openCellEditor = (from: number, to: number) => {
        const cell = new EditorView({
          parent: renderedCell,
          state: EditorState.create({ doc: "Crisp and sweet", extensions: [extension()] }),
        });
        jest.spyOn(cell, "coordsAtPos").mockReturnValue(CELL_CARET);
        cell.focus();
        cell.dispatch({ selection: { anchor: from, head: to } });
        return cell;
      };
      const crisp = TABLE.indexOf("Crisp");
      return { ...note, onSelect, unload, releaseInRenderedCell, openCellEditor, crisp };
    }

    it(`offers a Live Preview table cell selection once the note's editor takes it from the cell's own editor after the release, with its source line, placed and cleared in the cell's editor (${ISSUE_1128})`, () => {
      const { cm, onSelect, unload, releaseInRenderedCell, openCellEditor, crisp } = liveTable(
        EditorSelection.range(0, 5)
      );

      releaseInRenderedCell();
      const cell = openCellEditor(0, 5);
      expect(onSelect).not.toHaveBeenCalled();
      cm.dispatch({ selection: { anchor: crisp, head: crisp + 5 } });

      expect(onSelect).toHaveBeenCalledTimes(1);
      const [selection] = onSelect.mock.calls[0];
      expect(selection.quotes).toEqual([
        expect.objectContaining({ content: "Crisp", startLine: 5, endLine: 5 }),
      ]);
      expect(selection.quickAsk?.editor).toBe(cm);
      expect(selection.anchor()).toMatchObject({ left: 300, top: 220, width: 0, height: 16 });
      expect(cell.coordsAtPos).toHaveBeenCalledWith(5);
      selection.clear();
      expect(cell.state.selection.main).toMatchObject({ anchor: 5, head: 5 });
      cell.destroy();
      cm.destroy();
      unload();
    });

    it(`offers nothing for a selection the note's editor takes after a key press, a new mouse press, or a release outside the note (${ISSUE_1128})`, () => {
      const { cm, onSelect, unload, releaseInRenderedCell, crisp } = liveTable(
        EditorSelection.cursor(0)
      );
      const takeSelection = () => {
        cm.focus();
        cm.dispatch({ selection: { anchor: crisp, head: crisp + 5 } });
      };

      releaseInRenderedCell();
      cm.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", bubbles: true }));
      takeSelection();
      releaseInRenderedCell();
      cm.contentDOM.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
      takeSelection();
      releaseInRenderedCell();
      document.body.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      takeSelection();

      expect(onSelect).not.toHaveBeenCalled();
      cm.destroy();
      unload();
    });

    it(`offers text selected in a PDF without source lines or Quick Ask, under the PDF's path (${ISSUE_1126})`, () => {
      const { page, app } = openFileView("Attention is all you need", "pdf");
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      selectText(page.firstChild!, 9);
      page.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          quotes: [
            expect.objectContaining({
              content: "Attention",
              quoted: true,
              noteTitle: "Attention",
              notePath: "Papers/Attention.pdf",
              startLine: 0,
              endLine: 0,
            }),
          ],
          editor: null,
          quickAsk: null,
        })
      );
      expect(onSelect.mock.calls[0][0].anchor()).toBe(readingCaret);
      unload();
    });

    it(`records the PDF page a selection starts on and how many copies of its text come before it on that page (${ISSUE_1150})`, () => {
      const { page, app } = openFileView("", "pdf");
      const pdfPage = page.appendChild(document.createElement("div"));
      pdfPage.className = "page";
      pdfPage.dataset.pageNumber = "3";
      const lines = ["the launch\nplan", "covers the launch plan"].map((text) =>
        pdfPage.appendChild(document.createElement("span")).appendChild(new Text(text))
      );
      const { plugin, unload } = fakePlugin(app);
      const onSelect = jest.fn<void, [NoteSelection]>();

      watchNoteSelections(plugin, onSelect);
      const range = document.createRange();
      range.setStart(lines[1], 7);
      range.setEnd(lines[1], 22);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
      page.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));

      expect(onSelect.mock.calls[0][0].quotes).toEqual([
        expect.objectContaining({
          content: "the launch plan",
          startLine: 0,
          pdfPassage: { page: 3, copiesBefore: 1 },
        }),
      ]);
      unload();
    });

    it(`offers nothing in a Canvas card's text, which belongs to neither a Markdown view nor a PDF (${ISSUE_1100})`, () => {
      const { page: card, app } = openFileView("First idea", "canvas");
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
