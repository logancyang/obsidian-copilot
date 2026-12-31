import type { MarkPiece, SlopMark } from "@/slopCheck/ui/slopCheckState";
import { highlightLayer } from "@/utils/dom/textHighlights";
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { MarkdownView } from "obsidian";

const MARK_CLASS = "copilot-slop-mark";
const OPEN_LAYER = "copilot-slop-open";
const NO_MARKS: readonly SlopMark[] = Object.freeze([]);

export interface MarkedPlace {
  mark: SlopMark;
  piece: MarkPiece;
}

interface ShownMarks {
  marks: readonly SlopMark[];
  openId?: string;
}

const placeOf = ({ spec }: Decoration) => (spec as { place: MarkedPlace }).place;
const isSamePlace = (a: MarkedPlace, b: MarkedPlace) =>
  a.mark.id === b.mark.id && a.piece.from === b.piece.from;

const setMarks = StateEffect.define<ShownMarks>();
const keepOnlyMarks = StateEffect.define<ReadonlySet<string>>();

function decorate({ marks, openId }: ShownMarks): DecorationSet {
  return Decoration.set(
    marks.flatMap((mark) =>
      mark.pieces.map((piece) =>
        Decoration.mark({
          class: MARK_CLASS,
          attributes: {
            "data-strength": mark.strength,
            ...(mark.id === openId && { "data-open": "" }),
          },
          place: { mark, piece } satisfies MarkedPlace,
        }).range(piece.from, piece.to)
      )
    ),
    true
  );
}

export const slopMarksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(shown, transaction) {
    let next = shown.map(transaction.changes);
    transaction.changes.iterChangedRanges((_fromBefore, _toBefore, from, to) => {
      next = next.update({
        filterFrom: from,
        filterTo: to,
        filter: (markFrom, markTo) => markTo <= from || markFrom >= to,
      });
    });
    for (const effect of transaction.effects) {
      if (effect.is(setMarks)) next = decorate(effect.value);
      if (effect.is(keepOnlyMarks)) {
        next = next.update({
          filter: (_from, _to, mark) => effect.value.has(placeOf(mark).mark.id),
        });
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const NOT_RATED =
  "code, .math, mjx-container, .internal-embed, a.tag, .footnote-ref, table, h1, h2, h3, h4, h5, h6, .callout-title, .metadata-container, .mod-header, .mod-footer, svg, button";

interface RenderedText {
  text: string;
  runs: Array<{ node: Text; start: number; offset: number }>;
}

// Rendering rewrites punctuation, such as "\$5" to "$5" and "&amp;" to "&", so only letters and digits are compared.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const WORDS = /[\p{L}\p{N}]+/gu;
const lettersOf = (markdown: string) =>
  markdown
    .replace(/&#?\w+;/g, "")
    .match(WORDS)
    ?.join("") ?? "";

function renderedText(root: Element): RenderedText {
  const walker = root.ownerDocument.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) =>
      node.instanceOf(Element) &&
      (node.matches(NOT_RATED) || /^https?:\/\//.test(node.matches("a") ? node.textContent! : ""))
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
  );
  const rendered: RenderedText = { text: "", runs: [] };
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.instanceOf(Text)) continue;
    for (const run of node.data.matchAll(WORDS)) {
      rendered.runs.push({ node, start: rendered.text.length, offset: run.index });
      rendered.text += run[0];
    }
  }
  return rendered;
}

function rangeOf({ runs }: RenderedText, from: number, to: number): Range {
  const pointAt = (at: number) => {
    const { node, start, offset } = runs.findLast((run) => run.start <= at)!;
    return [node, offset + at - start] as const;
  };
  const range = runs[0].node.ownerDocument.createRange();
  range.setStart(...pointAt(from));
  const [lastNode, lastOffset] = pointAt(to - 1);
  range.setEnd(lastNode, lastOffset + 1);
  return range;
}

function boxAround(boxes: readonly DOMRect[]): DOMRect | null {
  const last = boxes.at(-1);
  if (!last) return null;
  const top = Math.min(...boxes.map((box) => box.top));
  return new DOMRect(last.left, top, last.width, last.bottom - top);
}

export class NoteMarks {
  private shown: ShownMarks = { marks: NO_MARKS };
  private rendered: Array<{ place: MarkedPlace; range: Range; layer: Highlight }> = [];
  private readonly observer: MutationObserver;

  constructor(
    private readonly view: MarkdownView,
    private readonly onSelect: (place: MarkedPlace) => void
  ) {
    // Obsidian builds a reading view and a Live Preview callout piece by piece as they come into sight, so their marks follow the text as it appears.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
    this.observer = new MutationObserver(() => this.markRenderedText());
    this.observer.observe(view.contentEl, { childList: true, subtree: true });
    view.contentEl.addEventListener("click", this.select);
  }

  show(marks: readonly SlopMark[], markedText: string | undefined, openId?: string): void {
    this.shown = { marks, openId };
    const { cm } = this.view.editor;
    if (cm?.state.field(slopMarksField, false)) {
      cm.dispatch({
        effects:
          cm.state.doc.toString() === markedText
            ? setMarks.of(this.shown)
            : keepOnlyMarks.of(new Set(marks.map(({ id }) => id))),
      });
    }
    this.markRenderedText();
  }

  reveal(place: MarkedPlace): void {
    const { view } = this;
    const { piece } = place;
    if (view.getMode() === "source" && view.editor.cm) {
      view.editor.cm.dispatch({
        effects: EditorView.scrollIntoView(this.spanInEditor(place)?.from ?? piece.from, {
          y: "center",
        }),
      });
      return;
    }
    const line = view.getViewData().slice(0, piece.from).split("\n").length - 1;
    view.currentMode.applyScroll(Math.max(line - 5, 0));
  }

  boxOf(place: MarkedPlace): DOMRect | null {
    const range =
      this.rendered.find((shown) => isSamePlace(shown.place, place))?.range ??
      this.rangeInEditor(place);
    return range && boxAround(Array.from(range.getClientRects()));
  }

  destroy(): void {
    this.observer.disconnect();
    this.view.contentEl.removeEventListener("click", this.select);
    this.clearRenderedText();
    const { cm } = this.view.editor;
    if (cm?.state.field(slopMarksField, false)) {
      cm.dispatch({ effects: setMarks.of({ marks: NO_MARKS }) });
    }
  }

  private spanInEditor(place: MarkedPlace): { from: number; to: number } | null {
    const { view } = this;
    const shown = view.editor.cm?.state.field(slopMarksField, false);
    if (!shown || view.getMode() !== "source") return null;
    for (const cursor = shown.iter(); cursor.value; cursor.next()) {
      if (isSamePlace(placeOf(cursor.value), place)) return { from: cursor.from, to: cursor.to };
    }
    return null;
  }

  private rangeInEditor(place: MarkedPlace): Range | null {
    const { cm } = this.view.editor;
    const span = this.spanInEditor(place);
    if (!cm || !span || span.from < cm.viewport.from || span.to > cm.viewport.to) return null;
    const range = cm.contentDOM.doc.createRange();
    const start = cm.domAtPos(span.from);
    const end = cm.domAtPos(span.to);
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range;
  }

  private readonly select = (event: MouseEvent): void => {
    const target = event.target as Element;
    if (target.closest("a, .cm-underline") || !target.doc.getSelection()?.isCollapsed) return;
    const place = target.closest(`.${MARK_CLASS}`)
      ? this.placeInEditor(event)
      : this.placeInRenderedText(event);
    if (place) this.onSelect(place);
  };

  private placeInEditor({ clientX: x, clientY: y }: MouseEvent): MarkedPlace | undefined {
    const { cm } = this.view.editor;
    const position = cm?.posAtCoords({ x, y });
    if (!cm || typeof position !== "number") return;
    let place: MarkedPlace | undefined;
    cm.state.field(slopMarksField).between(position, position, (_from, _to, mark) => {
      place = placeOf(mark);
    });
    return place;
  }

  private placeInRenderedText({ clientX: x, clientY: y }: MouseEvent): MarkedPlace | undefined {
    return this.rendered.find(({ range }) =>
      Array.from(range.getClientRects()).some(
        (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      )
    )?.place;
  }

  private markRenderedText(): void {
    this.clearRenderedText();
    const { contentEl } = this.view;
    const roots = contentEl.querySelectorAll(
      this.view.getMode() === "preview"
        ? ".markdown-reading-view .markdown-preview-sizer"
        : ".markdown-source-view .cm-callout"
    );
    for (const root of Array.from(roots)) this.markWithin(root);
  }

  private markWithin(root: Element): void {
    const rendered = renderedText(root);
    const { marks, openId } = this.shown;
    const places = marks
      .flatMap((mark) => mark.pieces.map((piece) => ({ mark, piece })))
      .sort((a, b) => a.piece.from - b.piece.from);
    let after = 0;
    for (const place of places) {
      const wanted = lettersOf(place.piece.text);
      const at = rendered.text.indexOf(wanted, after);
      if (at === -1) continue;
      after = at + wanted.length;
      const range = rangeOf(rendered, at, after);
      const layers = [
        `copilot-slop-${place.mark.strength}`,
        ...(place.mark.id === openId ? [OPEN_LAYER] : []),
      ];
      for (const name of layers) {
        const layer = highlightLayer(
          root.ownerDocument.defaultView!,
          name,
          name === OPEN_LAYER ? 1 : 0
        );
        layer.add(range);
        this.rendered.push({ place, range, layer });
      }
    }
  }

  private clearRenderedText(): void {
    for (const { range, layer } of this.rendered) layer.delete(range);
    this.rendered = [];
  }
}
