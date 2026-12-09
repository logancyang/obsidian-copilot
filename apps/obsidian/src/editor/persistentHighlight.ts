import {
  StateEffect,
  StateEffectType,
  StateField,
  type ChangeDesc,
  type Extension,
} from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import type { StyleSpec } from "style-mod";

export interface PersistentHighlightRange {
  id?: string;
  from: number;
  to: number;
}

export interface PersistentHighlightInstance {
  readonly field: StateField<readonly PersistentHighlightRange[]>;
  readonly effect: StateEffectType<readonly PersistentHighlightRange[]>;
  readonly extension: Extension;

  show(view: EditorView, from: number, to: number): void;

  hide(view: EditorView): void;

  buildEffects(
    view: EditorView,
    range: { from: number; to: number } | null
  ): StateEffect<unknown>[];

  getRange(view: EditorView): PersistentHighlightRange | null;

  showRanges(view: EditorView, ranges: readonly PersistentHighlightRange[]): void;

  getRanges(view: EditorView): readonly PersistentHighlightRange[];
}

const NO_RANGES: readonly PersistentHighlightRange[] = Object.freeze([]);

function isRemoved(changes: ChangeDesc, range: PersistentHighlightRange): boolean {
  let removed = false;
  changes.iterChangedRanges((fromA, toA) => {
    if (fromA <= range.from && toA >= range.to) removed = true;
  });
  return removed;
}

export interface PersistentHighlightOptions {
  style?: StyleSpec;
  dropReplacedRanges?: boolean;
}

export function createPersistentHighlight(
  className: string,
  {
    style = { backgroundColor: "var(--text-selection)" },
    dropReplacedRanges = false,
  }: PersistentHighlightOptions = {}
): PersistentHighlightInstance {
  const setEffect = StateEffect.define<readonly PersistentHighlightRange[]>();

  const mark = Decoration.mark({ class: className });

  function normalizeRange(
    docLength: number,
    range: PersistentHighlightRange
  ): PersistentHighlightRange | null {
    const clampedFrom = Math.max(0, Math.min(range.from, docLength));
    const clampedTo = Math.max(0, Math.min(range.to, docLength));
    if (clampedFrom === clampedTo) return null;
    return {
      ...range,
      from: Math.min(clampedFrom, clampedTo),
      to: Math.max(clampedFrom, clampedTo),
    };
  }

  function normalizeRanges(
    docLength: number,
    ranges: readonly PersistentHighlightRange[]
  ): readonly PersistentHighlightRange[] {
    const normalized = ranges.flatMap((range) => normalizeRange(docLength, range) ?? []);
    return normalized.length > 0 ? normalized : NO_RANGES;
  }

  const field = StateField.define<readonly PersistentHighlightRange[]>({
    create: () => NO_RANGES,

    update(value, tr) {
      let next = value;

      if (next.length > 0 && !tr.changes.empty) {
        // A pinned note passage that is deleted or typed over loses its highlight rather than marking the new text; Quick Ask and custom commands keep theirs on the replacement, where their Replace target also moves. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
        const mapped = next
          .filter((range) => !dropReplacedRanges || !isRemoved(tr.changes, range))
          .map((range) => ({
            ...range,
            from: tr.changes.mapPos(range.from, 1),
            to: tr.changes.mapPos(range.to, -1),
          }));
        next = normalizeRanges(tr.state.doc.length, mapped);
      }

      for (const effect of tr.effects) {
        if (!effect.is(setEffect)) continue;
        next = normalizeRanges(tr.state.doc.length, effect.value);
      }

      return next;
    },

    provide: (f) =>
      EditorView.decorations.from(f, (ranges) =>
        Decoration.set(
          ranges.map((range) => mark.range(range.from, range.to)),
          true
        )
      ),
  });

  const theme = EditorView.baseTheme({
    [`.${className}`]: { borderRadius: "2px", ...style },
  });

  const extension: Extension = [field, theme];

  function isInstalled(view: EditorView): boolean {
    return view.state.field(field, false) !== undefined;
  }

  function buildRangesEffects(
    view: EditorView,
    ranges: readonly PersistentHighlightRange[]
  ): StateEffect<unknown>[] {
    const normalized = normalizeRanges(view.state.doc.length, ranges);
    if (isInstalled(view)) return [setEffect.of(normalized)];
    return normalized.length > 0
      ? [StateEffect.appendConfig.of(extension), setEffect.of(normalized)]
      : [];
  }

  function buildEffects(
    view: EditorView,
    range: { from: number; to: number } | null
  ): StateEffect<unknown>[] {
    return buildRangesEffects(view, range ? [range] : NO_RANGES);
  }

  function showRanges(view: EditorView, ranges: readonly PersistentHighlightRange[]): void {
    const effects = buildRangesEffects(view, ranges);
    if (effects.length > 0) {
      view.dispatch({ effects });
    }
  }

  function show(view: EditorView, from: number, to: number): void {
    showRanges(view, [{ from, to }]);
  }

  function hide(view: EditorView): void {
    showRanges(view, NO_RANGES);
  }

  function getRanges(view: EditorView): readonly PersistentHighlightRange[] {
    return view.state.field(field, false) ?? NO_RANGES;
  }

  function getRange(view: EditorView): PersistentHighlightRange | null {
    return getRanges(view)[0] ?? null;
  }

  return {
    field,
    effect: setEffect,
    extension,
    show,
    hide,
    buildEffects,
    getRange,
    showRanges,
    getRanges,
  };
}
