import {
  createPersistentHighlight,
  type PersistentHighlightRange,
} from "@/editor/persistentHighlight";
import type { QuoteContext } from "@/types/message";
import { EditorSelection, type Text } from "@codemirror/state";
import { BlockType, EditorView, ViewPlugin, type Rect, type ViewUpdate } from "@codemirror/view";
import { logWarn } from "@/logger";
import { Component, editorInfoField, MarkdownRenderer, MarkdownView, type Plugin } from "obsidian";

type NoteQuote = Extract<QuoteContext, { sourceType: "note" }>;

const QUOTE_CLASS = "copilot-note-quote";
const QUOTE_STYLE = {
  backgroundColor: "color-mix(in srgb, var(--interactive-accent) 28%, transparent)",
  textDecoration: "underline 2px var(--interactive-accent)",
  textUnderlineOffset: "3px",
};
const quoteHighlight = createPersistentHighlight(QUOTE_CLASS, {
  style: QUOTE_STYLE,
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

interface ShownText {
  text: string;
  copiesBefore: number;
}

const PASSAGE_START = "\uE000";
const PASSAGE_END = "\uE001";

// Obsidian draws a Live Preview table as a widget over its source lines, which hides the editor's mark on a passage quoted from it, so that passage is found in the widget's visible text instead. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
function widgetOver(cm: EditorView, range: PersistentHighlightRange) {
  const block = cm.lineBlockAt(range.from);
  if (block.type !== BlockType.WidgetRange || range.to > block.to) return null;
  const el = Array.from(cm.contentDOM.children).find((child) => cm.posAtDOM(child) === block.from);
  return el ? { el, from: block.from, to: block.to } : null;
}

function findVisible(widget: Element, { text: passage, copiesBefore }: ShownText): Range | null {
  const doc = widget.ownerDocument;
  const walker = doc.createTreeWalker(widget, NodeFilter.SHOW_TEXT);
  const nodes: Array<{ node: Node; start: number }> = [];
  let text = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.checkVisibility()) continue;
    nodes.push({ node, start: text.length });
    text += node.textContent;
  }
  // Count complete copies as the renderer does, or a repeated digit can shift the highlight into an earlier row. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
  let at = -passage.length;
  for (let copy = 0; copy <= copiesBefore; copy++) {
    const next = text.indexOf(passage, at + passage.length);
    if (next === -1) return null;
    at = next;
  }
  const point = (offset: number, isEnd: boolean) => {
    const { node, start } = nodes.findLast((entry) =>
      isEnd ? entry.start < offset : entry.start <= offset
    )!;
    return [node, offset - start] as const;
  };
  const marked = doc.createRange();
  marked.setStart(...point(at, false));
  marked.setEnd(...point(at + passage.length, true));
  return marked;
}

// A rendered table shows a formatted passage without its Markdown, so Obsidian renders the table with the passage's ends marked to learn the text it shows. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
async function shownText(markdown: string, sourcePath: string): Promise<ShownText | null> {
  const el = createDiv();
  const component = new Component();
  component.load();
  try {
    await MarkdownRenderer.renderMarkdown(markdown, el, sourcePath, component);
  } finally {
    component.unload();
  }
  const shown = el.textContent ?? "";
  const start = shown.indexOf(PASSAGE_START);
  const end = shown.indexOf(PASSAGE_END, start);
  const text = shown.slice(start + 1, end);
  if (start === -1 || end === -1 || !text.trim()) return null;
  return { text, copiesBefore: shown.slice(0, start).split(text).length - 1 };
}

function renderedQuoteHighlights(
  onClick: (cm: EditorView, quoteId: string | undefined, event: MouseEvent) => void
) {
  return ViewPlugin.fromClass(
    class {
      readonly marked = new Map<string | undefined, Range>();
      private readonly shown = new Map<string, ShownText | null>();
      private readonly observer: MutationObserver;

      constructor(readonly cm: EditorView) {
        // Obsidian re-renders a table cell after its edit ends outside any editor update, which drops a mark on its old text. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
        this.observer = new MutationObserver(() => this.mark());
        this.observer.observe(cm.contentDOM, {
          childList: true,
          subtree: true,
          characterData: true,
        });
        // The editor ignores clicks inside a rendered table, so a click on a passage highlighted there is read from the page. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
        cm.contentDOM.addEventListener("click", this.click, true);
        this.mark();
      }

      update(update: ViewUpdate) {
        const field = quoteHighlight.field;
        if (
          update.docChanged ||
          update.startState.field(field, false) === update.state.field(field, false)
        )
          return;
        this.mark();
      }

      destroy() {
        this.observer.disconnect();
        this.cm.contentDOM.removeEventListener("click", this.click, true);
        this.shown.clear();
        this.unmark();
      }

      private readonly click = (event: MouseEvent) => {
        // A click ending a drag must leave the selection toolbar available. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
        if (
          (event.target as Element).closest("a") ||
          !this.cm.dom.ownerDocument.getSelection()?.isCollapsed
        )
          return;
        const { clientX: x, clientY: y } = event;
        const hit = Array.from(this.marked).findLast(([, range]) =>
          Array.from(range.getClientRects()).some(
            (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
          )
        );
        if (hit) onClick(this.cm, hit[0], event);
      };

      private registry() {
        const win = this.cm.dom.ownerDocument.defaultView!;
        const existing = win.CSS.highlights.get(QUOTE_CLASS);
        if (existing) return existing;
        const created = new win.Highlight();
        win.CSS.highlights.set(QUOTE_CLASS, created);
        return created;
      }

      private unmark() {
        const registry = this.registry();
        this.marked.forEach((range) => registry.delete(range));
        this.marked.clear();
      }

      private mark() {
        this.unmark();
        const { state } = this.cm;
        const wanted = new Set<string>();
        for (const range of quoteHighlight.getRanges(this.cm)) {
          const widget = widgetOver(this.cm, range);
          if (!widget) continue;
          const text = state.sliceDoc(range.from, range.to);
          const before = state.sliceDoc(widget.from, range.from);
          const markdown = [
            before,
            PASSAGE_START,
            text,
            PASSAGE_END,
            state.sliceDoc(range.to, widget.to),
          ].join("");
          wanted.add(markdown);
          const shown = this.shown.get(markdown);
          if (shown === undefined) this.render(markdown);
          if (!shown) continue;
          // Copies hidden in the table's Markdown, such as a link's address, would shift a count taken from the source, but a cell being edited shows its passage as written. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
          const found =
            findVisible(widget.el, shown) ??
            findVisible(widget.el, { text, copiesBefore: before.split(text).length - 1 });
          if (found) this.marked.set(range.id, found);
        }
        for (const markdown of this.shown.keys()) {
          if (!wanted.has(markdown)) this.shown.delete(markdown);
        }
        const registry = this.registry();
        this.marked.forEach((range) => registry.add(range));
      }

      private render(markdown: string) {
        this.shown.set(markdown, null);
        const path = this.cm.state.field(editorInfoField, false)?.file?.path ?? "";
        shownText(markdown, path).then(
          (shown) => {
            if (!this.shown.has(markdown)) return;
            this.shown.set(markdown, shown);
            this.mark();
          },
          (error) => logWarn("Failed to render a quoted table passage.", error)
        );
      }
    }
  );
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
  const shownInWidget = (cm: EditorView, range: PersistentHighlightRange) =>
    cm.plugin(renderedHighlights)?.marked.get(range.id);
  const passageEnd = (cm: EditorView, range: PersistentHighlightRange): Rect | null => {
    const boxes = shownInWidget(cm, range)?.getClientRects();
    const last = boxes?.[boxes.length - 1];
    if (!last) return cm.coordsAtPos(range.to, -1);
    return { left: last.right, right: last.right, top: last.top, bottom: last.bottom };
  };
  const openAt = (cm: EditorView, quote: QuoteContext, start: Rect) => {
    let box = start;
    // The comment form opens over the passage it is about and stays at its end as the note's text moves. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
    source.open(quote, cm.dom, () => {
      const range = quoteHighlight.getRanges(cm).find(({ id }) => id === quote.id);
      box = (range && passageEnd(cm, range)) ?? box;
      return new DOMRect(box.left, box.top, 0, box.bottom - box.top);
    });
  };
  const renderedHighlights = renderedQuoteHighlights((cm, quoteId, event) => {
    const quote = source.quotes()?.find(({ id }) => id === quoteId);
    const { clientX: x, clientY: y } = event;
    if (quote) openAt(cm, quote, { left: x, right: x, top: y, bottom: y });
  });

  plugin.register(source.subscribe(sync));
  plugin.registerEvent(workspace.on("file-open", sync));
  plugin.registerEvent(workspace.on("layout-change", sync));
  plugin.register(() => highlightAll(NO_QUOTES));
  plugin.registerEditorExtension([
    renderedHighlights,
    EditorView.baseTheme({ [`::highlight(${QUOTE_CLASS})`]: QUOTE_STYLE }),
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
      const end = passageEnd(cm, range);
      const open = () => openAt(cm, quote, pane);
      if (end && end.top >= pane.top && end.bottom <= pane.bottom) {
        open();
        return true;
      }
      // Scrolling the note closes its comment form, so the form opens once the scroll that brings its passage into view has ended. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
      cm.scrollDOM.addEventListener("scrollend", open, { once: true });
      const rendered = shownInWidget(cm, range)?.startContainer.parentElement;
      // Centering a whole table can leave a passage in it out of view, or move nothing, and the form would wait for a scroll that never ends. https://github.com/Brevilabs/obsidian-copilot-private/issues/1149
      if (rendered) {
        rendered.scrollIntoView({ block: "center" });
      } else {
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
