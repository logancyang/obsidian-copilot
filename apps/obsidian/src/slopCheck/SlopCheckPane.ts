import { NoteMarks, type MarkedPlace } from "@/slopCheck/NoteMarks";
import type { SlopCheck } from "@/slopCheck/SlopCheck";
import { SlopMarkPopover } from "@/slopCheck/ui/SlopMarkPopover";
import type { SlopMark } from "@/slopCheck/ui/slopCheckState";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import type { App, MarkdownView } from "obsidian";
import { createElement } from "react";
import type { Root } from "react-dom/client";

export interface SlopCheckPaneOptions {
  app: App;
  isPanelVisible: () => boolean;
  onChange: () => void;
}

const NO_MARKS: readonly SlopMark[] = Object.freeze([]);

export class SlopCheckPane {
  private readonly host: HTMLElement;
  private readonly root: Root;
  private readonly noteMarks: NoteMarks;
  private readonly unsubscribe: () => void;
  private opened: MarkedPlace | null = null;
  private hasCard = false;
  private box = new DOMRect();

  constructor(
    private readonly view: MarkdownView,
    private readonly check: SlopCheck,
    private readonly options: SlopCheckPaneOptions
  ) {
    this.host = view.containerEl.createDiv();
    this.root = createPluginRoot(this.host, options.app);
    this.noteMarks = new NoteMarks(view, (place) => this.open(place, !options.isPanelVisible()));
    this.unsubscribe = check.subscribe(() => this.render());
    this.render();
  }

  get openedId(): string | undefined {
    return this.opened?.mark.id;
  }

  toggle(mark: SlopMark): void {
    if (mark.id === this.openedId) return this.close();
    const place = { mark, piece: mark.pieces[0] };
    this.noteMarks.reveal(place);
    this.open(place, false);
  }

  readonly closeCard = (): void => {
    if (this.opened && this.hasCard) this.close();
  };

  destroy(): void {
    this.unsubscribe();
    this.noteMarks.destroy();
    this.root.unmount();
    this.host.remove();
  }

  render(): void {
    const { check } = this;
    const state = check.getState();
    const reading = state.kind === "ready" ? state.reading : null;
    const marks = reading?.marks ?? NO_MARKS;
    if (!marks.some(({ id }) => id === this.openedId)) this.opened = null;
    this.noteMarks.show(marks, check.scoredMarkdown, this.openedId);
    this.root.render(
      reading && this.opened && this.hasCard
        ? createElement(SlopMarkPopover, {
            mark: this.opened.mark,
            lang: reading.lang,
            box: this.readBox,
            boundary: this.view.containerEl,
            onDismiss: check.dismiss,
            onClose: this.closeCard,
          })
        : null
    );
    this.options.onChange();
  }

  private open(place: MarkedPlace, hasCard: boolean): void {
    this.opened = place;
    this.hasCard = hasCard;
    this.render();
  }

  private close(): void {
    this.opened = null;
    this.render();
  }

  private readonly readBox = (): DOMRect => {
    this.box = (this.opened && this.noteMarks.boxOf(this.opened)) ?? this.box;
    return this.box;
  };
}
