import {
  reportSelection,
  type KeyedSelection,
  type SelectionReport,
} from "@/selection/selectionStore";
import { isSourceModeOn } from "@/utils";
import { EditorView } from "@codemirror/view";
import { editorInfoField, FileView, MarkdownView, Platform, type App, type Plugin } from "obsidian";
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
    // Add to chat needs the desktop agent chat, so without this a phone or tablet has no way to send part of a note.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1179
    if (Platform.isMobile) {
      plugin.registerDomEvent(doc, "selectionchange", () => {
        const read = activeNoteSelection(plugin.app);
        if (read) schedule(read);
      });
    }
  });
}

function activeNoteSelection(app: App): (() => SelectionReport) | null {
  const view = app.workspace.getActiveViewOfType(FileView);
  const file = view?.file;
  if (!view || !file) return null;

  const report = (content: string, startLine: number, endLine: number): SelectionReport => {
    if (!content.trim()) return { location: file.path, context: null };
    return {
      location: file.path,
      key: `note:${file.path}:${startLine}:${endLine}:${content}`,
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
  };

  const renderedEl = renderedTextEl(view);
  if (renderedEl) {
    const selection = selectionInside(renderedEl);
    if (!selection) return null;
    // The chat takes the document's selection when it is tapped, so rendered text is read before the debounce. https://github.com/Brevilabs/obsidian-copilot-private/issues/1179
    const content = selection.toString();
    return () => report(content, 0, 0);
  }

  const cm = view instanceof MarkdownView ? view.editor.cm : undefined;
  if (!cm || !focusedEditor(cm)) return null;
  return () => {
    const { doc, selection } = cm.state;
    const { from, to } = selection.main;
    return report(doc.sliceString(from, to), doc.lineAt(from).number, doc.lineAt(to).number);
  };
}

// Obsidian's PDF viewer renders a selectable text layer, so a PDF passage is quoted like reading view's rendered text. https://github.com/Brevilabs/obsidian-copilot-private/issues/1126
function renderedTextEl(view: FileView): HTMLElement | null {
  if (view instanceof MarkdownView) {
    return view.getMode() === "preview" ? view.previewMode.containerEl : null;
  }
  return view.getViewType() === "pdf" ? view.contentEl : null;
}

// Only rendered text inside the note is a note selection, not one that runs into chat. https://github.com/Brevilabs/obsidian-copilot-private/issues/597
function selectionInside(el: HTMLElement): Selection | null {
  const selection = el.ownerDocument.getSelection();
  const { anchorNode, focusNode } = selection ?? {};
  if (!anchorNode || !focusNode) return null;
  return el.contains(anchorNode) && el.contains(focusNode) ? selection : null;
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

// A PDF quote keeps its page and which copy of its text on that page it is, so its highlight finds the passage in text the PDF repeats. https://github.com/Brevilabs/obsidian-copilot-private/issues/1150
function pdfPassage(page: HTMLElement, range: Range, content: string) {
  const before = page.ownerDocument.createRange();
  before.setStart(page, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const squeeze = (text: string) => text.replace(/\s+/g, "");
  const copiesBefore = squeeze(before.toString()).split(squeeze(content)).length - 1;
  return { pdfPassage: { page: Number(page.dataset.pageNumber), copiesBefore } };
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
  const readingEl = renderedTextEl(view);
  if (readingEl) {
    const selection = selectionInside(readingEl);
    if (!selection?.focusNode) return null;
    const content = selection.toString();
    if (!content.trim()) return null;
    const caret = doc.createRange();
    caret.setStart(selection.focusNode, selection.focusOffset);
    const range = selection.getRangeAt(0).cloneRange();
    const page = markdown
      ? null
      : range.startContainer.parentElement?.closest<HTMLElement>(".page");
    return {
      view,
      // Rendered Markdown does not expose reliable source line numbers for every selection. https://github.com/Brevilabs/obsidian-copilot-private/issues/597
      quotes: [{ ...quote(content, 0, 0), ...(page && pdfPassage(page, range, content)) }],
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
  // A Live Preview table cell is edited in an editor nested in the note's, which shows the selection the note's editor holds as source text. https://github.com/Brevilabs/obsidian-copilot-private/issues/1128
  const shown = focusedEditor(cm) ?? cm;
  const { head } = shown.state.selection.main;
  const caret = shown.coordsAtPos(head);
  if (quotes.length === 0 || !caret) return null;
  return {
    view,
    quotes,
    anchor: () => {
      const box = shown.coordsAtPos(head) ?? caret;
      return new DOMRect(box.left, box.top, 0, box.bottom - box.top);
    },
    editor: cm,
    quickAsk: markdown && !isSourceModeOn(app) ? { view: markdown, editor: cm } : null,
    clear: () => shown.dispatch({ selection: { anchor: head } }),
  };
}

function focusedEditor(cm: EditorView | undefined): EditorView | null {
  const holder = cm?.root.activeElement?.closest<HTMLElement>(".cm-editor");
  const editor = holder && cm?.dom.contains(holder) ? EditorView.findFromDOM(holder) : null;
  return editor?.hasFocus ? editor : null;
}

export function watchNoteSelections(
  plugin: Plugin,
  onSelect: (selection: NoteSelection) => void
): void {
  let releasedIn: EditorView | null = null;
  const offer = (target: Element): boolean => {
    const selection = noteSelection(plugin.app, target);
    // The palette command reads the editor's selection while the palette holds focus, so only a release in the note needs editor focus. https://github.com/Brevilabs/obsidian-copilot-private/issues/1105
    if (!selection || (selection.editor && !focusedEditor(selection.editor))) return false;
    releasedIn = null;
    onSelect(selection);
    return true;
  };
  // A Live Preview table cell takes a mouse selection into its own editor only after the release, so the note's editor offers it once it arrives. https://github.com/Brevilabs/obsidian-copilot-private/issues/1128
  plugin.registerEditorExtension(
    EditorView.updateListener.of((update) => {
      if (update.view === releasedIn && update.selectionSet) offer(update.view.contentDOM);
    })
  );
  const forget = () => {
    releasedIn = null;
  };
  watchEveryDocument(plugin, (doc) => {
    // Only a left-button mouse selection shows the tooltip: users found it intrusive after a keyboard selection, and a right-click opens the editor's context menu. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    plugin.registerDomEvent(doc, "pointerup", (event) => {
      const target = event.target as Element;
      if (event.button !== 0 || offer(target)) return;
      const cm = plugin.app.workspace.getActiveViewOfType(MarkdownView)?.editor.cm;
      releasedIn = cm?.dom.contains(target) ? cm : null;
    });
    plugin.registerDomEvent(doc, "pointerdown", forget);
    plugin.registerDomEvent(doc, "keydown", forget);
  });
}
