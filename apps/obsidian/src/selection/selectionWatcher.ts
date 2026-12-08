import {
  reportSelection,
  type KeyedSelection,
  type SelectionReport,
} from "@/selection/selectionStore";
import { isSourceModeOn } from "@/utils";
import { EditorView } from "@codemirror/view";
import {
  editorInfoField,
  MarkdownView,
  type App,
  type MarkdownFileInfo,
  type Plugin,
} from "obsidian";
import { v4 as uuidv4 } from "uuid";

export function editorSelectionReport({
  editor,
  file,
}: Pick<MarkdownFileInfo, "editor" | "file">): SelectionReport | null {
  const range = editor?.listSelections()[0];
  if (!editor || !range || !file) return null;

  const content = editor.getSelection();
  if (!content.trim()) return { location: file.path, context: null };

  const [startLine, endLine] = [range.anchor.line + 1, range.head.line + 1].sort((a, b) => a - b);
  return {
    location: file.path,
    key: `${file.path}:${range.anchor.line}:${range.anchor.ch}:${range.head.line}:${range.head.ch}`,
    context: {
      id: uuidv4(),
      content,
      sourceType: "note",
      noteTitle: file.basename,
      notePath: file.path,
      startLine,
      endLine,
    },
  };
}

export function readingSelectionReport(app: App, doc: Document): SelectionReport | null {
  const selection = doc.getSelection();
  const anchor = selection?.anchorNode;
  const focus = selection?.focusNode;
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  const file = view?.file;
  if (!anchor || !focus || !file || view.getMode() !== "preview") return null;

  // Only rendered text inside the note is a note selection; a later chat
  // selection leaves the pending one attached. https://github.com/Brevilabs/obsidian-copilot-private/issues/597
  const readingEl = view.previewMode.containerEl;
  if (!readingEl.contains(anchor) || !readingEl.contains(focus)) return null;

  const content = selection.toString();
  if (!content.trim()) return { location: file.path, context: null };

  // Rendered Markdown does not expose reliable source line numbers for every selection.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/597
  return {
    location: file.path,
    key: `preview:${file.path}:${content}`,
    context: {
      id: uuidv4(),
      content,
      sourceType: "note",
      noteTitle: file.basename,
      notePath: file.path,
      startLine: 0,
      endLine: 0,
    },
  };
}

export type InputSelectionSource = (app: App) => (() => SelectionReport) | null;

export function watchSelections(
  plugin: Plugin,
  inputSources: readonly InputSelectionSource[] = []
): void {
  let timer: number | undefined;
  const schedule = (read: () => SelectionReport | null) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const report = read();
      if (report) reportSelection(report);
    }, 500);
  };
  plugin.register(() => window.clearTimeout(timer));

  const readInputSources = () => {
    for (const source of inputSources) {
      const read = source(plugin.app);
      if (read) schedule(read);
    }
  };

  plugin.registerEditorExtension(
    EditorView.updateListener.of((update) => {
      if (!update.selectionSet || !update.view.hasFocus) return;

      // The originating editor identifies its note even in a popout, where
      // the active leaf may differ. https://github.com/Brevilabs/obsidian-copilot-private/issues/597
      const info = update.state.field(editorInfoField, false);
      if (info?.file) schedule(() => editorSelectionReport(info));
      // A Canvas card's editor has no note of its own and runs in an iframe the click and key listeners never hear,
      // so its selection is read through the input sources. https://github.com/Brevilabs/obsidian-copilot-private/issues/1086
      else readInputSources();
    })
  );
  watchEveryDocument(plugin, (doc) => {
    plugin.registerDomEvent(doc, "selectionchange", () => {
      const report = readingSelectionReport(plugin.app, doc);
      if (report) schedule(() => report);
    });
    // Canvas views such as Excalidraw select without a DOM selection, so they are read after each click or key.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/794
    plugin.registerDomEvent(doc, "pointerup", readInputSources);
    plugin.registerDomEvent(doc, "keyup", readInputSources);
  });
}

function watchEveryDocument(plugin: Plugin, watchDocument: (doc: Document) => void): void {
  // Loading while a popout such as Settings had focus left the main window unwatched until an app reload.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1017
  // On an app restart Copilot can finish starting before the workspace exists, so the windows are read once it loads.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1080
  const { workspace } = plugin.app;
  workspace.onLayoutReady(() => {
    const openDocs = new Set([workspace.rootSplit.doc]);
    workspace.iterateAllLeaves((leaf) => openDocs.add(leaf.getContainer().doc));
    openDocs.forEach(watchDocument);
    plugin.registerEvent(workspace.on("window-open", (win) => watchDocument(win.doc)));
  });
}

type NoteQuote = Extract<KeyedSelection["context"], { sourceType: "note" }> & {
  quoted: true;
};

export interface NoteSelection {
  view: MarkdownView;
  quotes: NoteQuote[];
  anchor: () => DOMRect;
  quickAskEditor: EditorView | null;
  clear: () => void;
}

function noteSelection(app: App, target: Node): NoteSelection | null {
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  const file = view?.file;
  if (!view || !file || !view.containerEl.contains(target)) return null;

  const doc = view.containerEl.ownerDocument;
  if (view.getMode() === "preview") {
    const context = readingSelectionReport(app, doc)?.context;
    const selection = doc.getSelection();
    if (context?.sourceType !== "note" || !selection?.focusNode) return null;
    const caret = doc.createRange();
    caret.setStart(selection.focusNode, selection.focusOffset);
    const range = selection.getRangeAt(0).cloneRange();
    return {
      view,
      quotes: [{ ...context, quoted: true }],
      // A triple-click ends the selection at a paragraph boundary, where the caret has no box to place the tooltip at. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
      anchor: () => caret.getClientRects()[0] ?? range.getBoundingClientRect(),
      quickAskEditor: null,
      clear: () => selection.removeAllRanges(),
    };
  }

  const cm = view.editor.cm;
  if (!cm?.hasFocus) return null;
  const { doc: text, selection } = cm.state;
  const quotes = selection.ranges.flatMap((range): NoteQuote[] => {
    const content = text.sliceString(range.from, range.to);
    if (!content.trim()) return [];
    const [startLine, endLine] = [text.lineAt(range.from).number, text.lineAt(range.to).number];
    return [
      {
        id: uuidv4(),
        sourceType: "note",
        quoted: true,
        content,
        noteTitle: file.basename,
        notePath: file.path,
        startLine,
        endLine,
      },
    ];
  });
  const { head } = selection.main;
  const caret = cm.coordsAtPos(head);
  if (quotes.length === 0 || !caret) return null;
  return {
    view,
    quotes,
    anchor: () => {
      const box = cm.coordsAtPos(head) ?? caret;
      return new DOMRect(box.left, box.top, 0, box.bottom - box.top);
    },
    quickAskEditor: isSourceModeOn(app) ? null : cm,
    clear: () => cm.dispatch({ selection: { anchor: head } }),
  };
}

export function watchNoteSelections(
  plugin: Plugin,
  onSelect: (selection: NoteSelection) => void
): void {
  const read = (event: Event) => {
    const selection = noteSelection(plugin.app, event.target as Node);
    if (selection) onSelect(selection);
  };
  watchEveryDocument(plugin, (doc) => {
    // Only a left-button mouse selection shows the tooltip: users found it intrusive after a keyboard selection, and a right-click opens the editor's context menu. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    plugin.registerDomEvent(doc, "pointerup", (event) => {
      if (event.button === 0) read(event);
    });
  });
}
