import { NoteMarks, type MarkedPlace } from "@/slopCheck/NoteMarks";
import type { SlopCheck } from "@/slopCheck/SlopCheck";
import { SlopCheckPanel, type SlopCheckPanelProps } from "@/slopCheck/ui/SlopCheckPanel";
import type { SlopMark } from "@/slopCheck/ui/slopCheckState";
import { openCopilotSettings } from "@/settings/openSettings";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import type { App, MarkdownView } from "obsidian";
import { createElement } from "react";
import type { Root } from "react-dom/client";

export interface SlopCheckPaneOptions {
  app: App;
  startsExpanded: boolean;
  onClose: () => void;
}

const NO_MARKS: readonly SlopMark[] = Object.freeze([]);

export class SlopCheckPane {
  private readonly host: HTMLElement;
  private readonly root: Root;
  private readonly noteMarks: NoteMarks;
  private readonly unsubscribe: () => void;
  private current: MarkedPlace | null = null;
  private cardOpen = false;
  private box = new DOMRect();

  constructor(
    private readonly view: MarkdownView,
    private readonly check: SlopCheck,
    private readonly options: SlopCheckPaneOptions
  ) {
    this.host = view.containerEl.createDiv({ cls: "copilot-slop-bar" });
    view.contentEl.before(this.host);
    this.root = createPluginRoot(this.host, options.app);
    this.noteMarks = new NoteMarks(view, (place) => this.openCard(place));
    this.unsubscribe = check.subscribe(() => this.render());
    this.render();
  }

  readonly closeCard = (): void => {
    if (!this.cardOpen) return;
    this.cardOpen = false;
    this.render();
  };

  destroy(): void {
    this.unsubscribe();
    this.noteMarks.destroy();
    this.root.unmount();
    this.host.remove();
  }

  render(): void {
    const { check, options } = this;
    const state = check.getState();
    const marks = this.marks();
    const at = marks.findIndex(({ id }) => id === this.current?.mark.id);
    if (at === -1) this.cardOpen = false;
    this.noteMarks.show(
      marks,
      (markdown) => check.isScoreOf(markdown),
      this.cardOpen ? this.current?.mark.id : undefined
    );
    const props: SlopCheckPanelProps = {
      state,
      startsExpanded: options.startsExpanded,
      currentMark: at === -1 ? undefined : at,
      opened:
        this.cardOpen && this.current && state.kind === "ready"
          ? { mark: this.current.mark, lang: state.reading.lang, box: this.readBox }
          : null,
      boundary: this.view.containerEl,
      onStep: this.step,
      onGoToPattern: (pattern) => this.goToNext((mark) => mark.pattern === pattern),
      onGoToPassage: ({ from, to }) => this.goTo(marks.find((m) => m.from >= from && m.from < to)),
      onDismiss: check.dismiss,
      onCloseCard: this.closeCard,
      onRestoreDismissed: check.restoreDismissed,
      onRetry: () => void check.retry(),
      onOpenLicenseSettings: () => openCopilotSettings(options.app, this.host.win, "basic"),
      onClose: options.onClose,
    };
    this.root.render(createElement(SlopCheckPanel, props));
  }

  private marks(): readonly SlopMark[] {
    const state = this.check.getState();
    return state.kind === "ready" ? state.reading.marks : NO_MARKS;
  }

  private readonly step = (direction: 1 | -1): void => {
    const marks = this.marks();
    const at = marks.findIndex(({ id }) => id === this.current?.mark.id);
    const next = at === -1 && direction === -1 ? marks.length - 1 : at + direction;
    this.goTo(marks[(next + marks.length) % marks.length]);
  };

  private goToNext(matches: (mark: SlopMark) => boolean): void {
    const marks = this.marks();
    const at = marks.findIndex(({ id }) => id === this.current?.mark.id);
    this.goTo(marks.slice(at + 1).find(matches) ?? marks.find(matches));
  }

  private goTo(mark: SlopMark | undefined): void {
    if (!mark) return;
    const place = { mark, piece: mark.pieces[0] };
    this.noteMarks.reveal(place);
    this.openCard(place);
  }

  private openCard(place: MarkedPlace): void {
    this.current = place;
    this.cardOpen = true;
    this.box = this.host.getBoundingClientRect();
    this.render();
  }

  private readonly readBox = (): DOMRect => {
    this.box = (this.current && this.noteMarks.boxOf(this.current)) ?? this.box;
    return this.box;
  };
}
