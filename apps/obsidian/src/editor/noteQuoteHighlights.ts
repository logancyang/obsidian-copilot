import {
  createPersistentHighlight,
  type PersistentHighlightRange,
} from "@/editor/persistentHighlight";
import type { QuoteContext } from "@/types/message";
import { EditorSelection, type Text } from "@codemirror/state";
import { EditorView, type Rect } from "@codemirror/view";
import { MarkdownView, type Plugin } from "obsidian";

type NoteQuote = Extract<QuoteContext, { sourceType: "note" }>;

const QUOTE_CLASS = "copilot-note-quote";
const quoteHighlight = createPersistentHighlight(QUOTE_CLASS, {
  style: {
    backgroundColor: "color-mix(in srgb, var(--interactive-accent) 28%, transparent)",
    textDecoration: "underline 2px var(--interactive-accent)",
    textUnderlineOffset: "3px",
  },
  dropReplacedRanges: true,
});
const NO_QUOTES: readonly QuoteContext[] = Object.freeze([]);

export interface NoteQuoteSource {
  quotes: () => readonly QuoteContext[] | undefined;
  subscribe: (listener: () => void) => () => void;
  open: (quote: QuoteContext, noteEl: HTMLElement, anchor: () => DOMRect) => void;
}

// A note quote records its text and starting line, not offsets, and the note may have been reopened or edited since; the copy nearest that line is the pinned one. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
function locate(doc: Text, quote: NoteQuote): PersistentHighlightRange | null {
  const text = doc.toString();
  const near = doc.line(Math.min(Math.max(quote.startLine, 1), doc.lines)).from;
  const found = [text.lastIndexOf(quote.content, near), text.indexOf(quote.content, near)].filter(
    (at) => at !== -1
  );
  if (found.length === 0) return null;
  const lineGap = (at: number) => Math.abs(doc.lineAt(at).number - quote.startLine);
  const from = found.reduce((best, at) => (lineGap(at) < lineGap(best) ? at : best));
  return { id: quote.id, from, to: from + quote.content.length };
}

function highlightQuotes(cm: EditorView, quotes: readonly NoteQuote[]): void {
  const shown = quoteHighlight.getRanges(cm);
  const next = quotes.flatMap(
    (quote) => shown.find((range) => range.id === quote.id) ?? locate(cm.state.doc, quote) ?? []
  );
  if (next.length === shown.length && next.every((range, i) => range === shown[i])) return;
  quoteHighlight.showRanges(cm, next);
}

export function watchNoteQuoteHighlights(
  plugin: Plugin,
  source: NoteQuoteSource
): (quoteId: string) => boolean {
  const { workspace } = plugin.app;
  const highlightAll = (quotes: readonly QuoteContext[], only?: EditorView) => {
    for (const { view } of workspace.getLeavesOfType("markdown")) {
      if (!(view instanceof MarkdownView) || !view.file || !view.editor.cm) continue;
      const { cm } = view.editor;
      if (only && cm !== only) continue;
      const path = view.file.path;
      highlightQuotes(
        cm,
        quotes.filter(
          (quote): quote is NoteQuote => quote.sourceType === "note" && quote.notePath === path
        )
      );
    }
  };
  const sync = () => highlightAll(source.quotes() ?? NO_QUOTES);
  const openAt = (cm: EditorView, quote: QuoteContext, start: Rect) => {
    let box = start;
    // The comment form opens over the passage it is about and stays at its end as the note's text moves. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
    source.open(quote, cm.dom, () => {
      const range = quoteHighlight.getRanges(cm).find(({ id }) => id === quote.id);
      box = (range && cm.coordsAtPos(range.to, -1)) ?? box;
      return new DOMRect(box.left, box.top, 0, box.bottom - box.top);
    });
  };

  plugin.register(source.subscribe(sync));
  plugin.registerEvent(workspace.on("file-open", sync));
  plugin.registerEvent(workspace.on("layout-change", sync));
  plugin.register(() => highlightAll(NO_QUOTES));
  plugin.registerEditorExtension([
    // An edit drops a highlight whose passage it covers, yet the text can come straight back: undo of a delete, or a second pane receiving the edit as a whole-line replacement. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
    EditorView.updateListener.of((update) => {
      if (update.docChanged) highlightAll(source.quotes() ?? NO_QUOTES, update.view);
    }),
    EditorView.domEventHandlers({
      click(event, cm) {
        const target = event.target as Element;
        // Live Preview opens a link inside a pinned passage on the same click, so that click belongs to the link, not the quote. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
        if (target.closest("a, .cm-underline")) return false;
        if (!target.closest(`.${QUOTE_CLASS}`) || !cm.state.selection.main.empty) return false;
        const pos = cm.posAtCoords({ x: event.clientX, y: event.clientY });
        const hit = quoteHighlight
          .getRanges(cm)
          .findLast((range) => pos !== null && range.from <= pos && pos <= range.to);
        const quote = source.quotes()?.find((candidate) => candidate.id === hit?.id);
        if (!quote) return false;
        const { clientX: x, clientY: y } = event;
        openAt(cm, quote, { left: x, right: x, top: y, bottom: y });
        return false;
      },
    }),
  ]);

  // A note quote's badge opens its comment over the passage only where an editing pane shows it; a reading view, a background tab or deleted text leaves the chat to open it at the badge. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
  return (quoteId) => {
    const quote = source.quotes()?.find(({ id }) => id === quoteId);
    for (const { view } of workspace.getLeavesOfType("markdown")) {
      if (!quote || !(view instanceof MarkdownView) || !view.editor.cm?.dom.isShown()) continue;
      const { cm } = view.editor;
      const range = quoteHighlight.getRanges(cm).find(({ id }) => id === quoteId);
      if (!range) continue;
      const pane = cm.scrollDOM.getBoundingClientRect();
      const end = cm.coordsAtPos(range.to, -1);
      const open = () => openAt(cm, quote, pane);
      if (end && end.top >= pane.top && end.bottom <= pane.bottom) {
        open();
      } else {
        // Scrolling the note closes its comment form, so the form opens once the scroll that brings its passage into view has ended. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
        cm.scrollDOM.addEventListener("scrollend", open, { once: true });
        cm.dispatch({
          effects: EditorView.scrollIntoView(EditorSelection.range(range.from, range.to), {
            y: "center",
          }),
        });
      }
      return true;
    }
    return false;
  };
}
