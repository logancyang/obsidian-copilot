import {
  reportSelection,
  type KeyedSelection,
  type SelectionReport,
} from "@/selection/selectionStore";
import { isSourceModeOn } from "@/utils";
import { EditorView } from "@codemirror/view";
import { editorInfoField, FileView, MarkdownView, type App, type Plugin } from "obsidian";
import { v4 as uuidv4 } from "uuid";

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
      // A Canvas card's editor has no note of its own and runs in an iframe the click and key listeners never hear,
      // so its selection is read through the input sources. https://github.com/Brevilabs/obsidian-copilot-private/issues/1086
      if (!update.state.field(editorInfoField, false)?.file) readInputSources();
    })
  );
  watchEveryDocument(plugin, (doc) => {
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
  let unloaded = false;
  plugin.register(() => {
    unloaded = true;
  });
  workspace.onLayoutReady(() => {
    // A start that failed before the layout loaded already unloaded the plugin, which would keep these listeners forever.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1120
    if (unloaded) return;
    const openDocs = new Set([workspace.rootSplit.doc]);
    // A truthy return stops the scan of a split, which skipped every popout after the first.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1120
    workspace.iterateAllLeaves((leaf) => {
      openDocs.add(leaf.getContainer().doc);
    });
    openDocs.forEach(watchDocument);
    plugin.registerEvent(workspace.on("window-open", (win) => watchDocument(win.doc)));
  });
}

type NoteQuote = Extract<KeyedSelection["context"], { sourceType: "note" }> & {
  quoted: true;
};

export interface NoteSelection {
  view: FileView;
  quotes: NoteQuote[];
  anchor: () => DOMRect;
  editor: EditorView | null;
  quickAsk: { view: MarkdownView; editor: EditorView } | null;
  clear: () => void;
}

export function noteSelection(app: App, target: Element): NoteSelection | null {
  const view = app.workspace.getActiveViewOfType(FileView);
  const file = view?.file;
  if (!view || !file || !view.containerEl.contains(target)) return null;
  const markdown = view instanceof MarkdownView ? view : null;

  const quote = (content: string, startLine: number, endLine: number): NoteQuote => ({
    id: uuidv4(),
    sourceType: "note",
    quoted: true,
    content,
    noteTitle: file.basename,
    notePath: file.path,
    startLine,
    endLine,
  });

  const doc = view.containerEl.ownerDocument;
  // Obsidian's PDF viewer renders a selectable text layer, so a PDF passage is quoted like reading view's rendered text. https://github.com/Brevilabs/obsidian-copilot-private/issues/1126
  const readingEl = markdown
    ? markdown.getMode() === "preview" && markdown.previewMode.containerEl
    : view.getViewType() === "pdf" && view.contentEl;
  if (readingEl) {
    const selection = doc.getSelection();
    const { anchorNode, focusNode } = selection ?? {};
    // Only rendered text inside the note is a note selection, not one that runs into chat. https://github.com/Brevilabs/obsidian-copilot-private/issues/597
    if (!selection || !anchorNode || !focusNode) return null;
    if (!readingEl.contains(anchorNode) || !readingEl.contains(focusNode)) return null;
    const content = selection.toString();
    if (!content.trim()) return null;
    const caret = doc.createRange();
    caret.setStart(focusNode, selection.focusOffset);
    const range = selection.getRangeAt(0).cloneRange();
    return {
      view,
      // Rendered Markdown does not expose reliable source line numbers for every selection. https://github.com/Brevilabs/obsidian-copilot-private/issues/597
      quotes: [quote(content, 0, 0)],
      // A triple-click ends the selection at a paragraph boundary, where the caret has no box to place the tooltip at. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
      anchor: () => caret.getClientRects()[0] ?? range.getBoundingClientRect(),
      editor: null,
      quickAsk: null,
      clear: () => selection.removeAllRanges(),
    };
  }

  // Plugins such as LaTeX Live edit other files in a CodeMirror editor of their own, whose text users quote like a note's. https://github.com/Brevilabs/obsidian-copilot-private/issues/1127
  const editorEl = target.closest<HTMLElement>(".cm-editor");
  const cm = markdown ? markdown.editor.cm : editorEl && EditorView.findFromDOM(editorEl);
  if (!cm) return null;
  const { doc: text, selection } = cm.state;
  const quotes = selection.ranges.flatMap((range) => {
    const content = text.sliceString(range.from, range.to);
    if (!content.trim()) return [];
    return [quote(content, text.lineAt(range.from).number, text.lineAt(range.to).number)];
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
    editor: cm,
    quickAsk: markdown && !isSourceModeOn(app) ? { view: markdown, editor: cm } : null,
    clear: () => cm.dispatch({ selection: { anchor: head } }),
  };
}

export function watchNoteSelections(
  plugin: Plugin,
  onSelect: (selection: NoteSelection) => void
): void {
  const read = (event: Event) => {
    const selection = noteSelection(plugin.app, event.target as Element);
    // The palette command reads the editor's selection while the palette holds focus, so only a release in the note needs editor focus. https://github.com/Brevilabs/obsidian-copilot-private/issues/1105
    if (selection && (!selection.editor || selection.editor.hasFocus)) onSelect(selection);
  };
  watchEveryDocument(plugin, (doc) => {
    // Only a left-button mouse selection shows the tooltip: users found it intrusive after a keyboard selection, and a right-click opens the editor's context menu. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    plugin.registerDomEvent(doc, "pointerup", (event) => {
      if (event.button === 0) read(event);
    });
  });
}
