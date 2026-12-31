import {
  COMMAND_IDS,
  COMMAND_NAMES,
  NOTE_COMPANION_ICON_ID,
  NOTE_COMPANION_VIEWTYPE,
} from "@/constants";
import { logError } from "@/logger";
import { slopMarksField } from "@/slopCheck/NoteMarks";
import type { JevClient } from "@/slopCheck/jev";
import { toProse } from "@/slopCheck/scoring/prose";
import type { CheckedNote, CheckedNotes } from "@/slopCheck/slopMarksTool";
import { SlopCheck } from "@/slopCheck/SlopCheck";
import { ensureSlopCheck } from "@/slopCheck/slopCheckAccess";
import { SlopCheckPane } from "@/slopCheck/SlopCheckPane";
import type { SlopMark, SlopPanel } from "@/slopCheck/ui/slopCheckState";
import { getVaultBase, toVaultRelative } from "@/utils/vaultPath";
import {
  debounce,
  MarkdownView,
  normalizePath,
  type Debouncer,
  type Plugin,
  TFile,
} from "obsidian";

export const ACCEPTED_KEY = "copilot-slop-check-accepted";
export const PANEL_KEY = "copilot-note-companion-panel";

const TYPING_PAUSE_MS = 1000;
const LONG_NOTE_SENTENCES = 2000;
const UNOPENED_CLASS = "copilot-note-companion-unopened";
const NO_NOTE: SlopPanel = Object.freeze({ kind: "noNote" });

interface OpenCheck {
  check: SlopCheck;
  readSoon: Debouncer<[], void>;
}

const withPlainLineEnds = (text: string) => text.replace(/\r\n?/g, "\n");
const textOf = (view: MarkdownView) => withPlainLineEnds(view.getViewData());

export class SlopCheckController implements CheckedNotes {
  private readonly checks = new WeakMap<TFile, SlopCheck>();
  private readonly open = new Map<TFile, OpenCheck>();
  private readonly panes = new Map<MarkdownView, { file: TFile; pane: SlopCheckPane }>();
  private readonly listeners = new Set<() => void>();
  private shownNote: MarkdownView | null = null;
  private longNote: { file: TFile; sentences: number } | null = null;
  private panel: SlopPanel = NO_NOTE;

  constructor(
    private readonly plugin: Plugin,
    private readonly client: JevClient,
    private readonly revealPanel: () => Promise<unknown>
  ) {}

  readonly getPanel = (): SlopPanel => this.panel;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  start(): void {
    const { plugin } = this;
    const { app } = plugin;
    const { vault, workspace } = app;
    plugin.registerEditorExtension(slopMarksField);
    plugin.registerEvent(workspace.on("layout-change", this.sync));
    plugin.registerEvent(workspace.on("file-open", this.sync));
    plugin.registerEvent(workspace.on("active-leaf-change", this.sync));
    plugin.registerEvent(
      workspace.on("editor-change", (_editor, { file }) => {
        if (!file || !this.open.has(file)) return;
        for (const shown of this.panes.values()) if (shown.file === file) shown.pane.closeCard();
        this.open.get(file)?.readSoon();
      })
    );
    plugin.registerEvent(
      vault.on("modify", (file) => {
        if (file instanceof TFile) this.open.get(file)?.readSoon();
      })
    );
    plugin.registerEvent(
      workspace.on("file-menu", (menu, file, source, leaf) => {
        const view = leaf?.view;
        if (source !== "more-options" || !(view instanceof MarkdownView) || view.file !== file) {
          return;
        }
        menu.addItem((item) =>
          item
            .setTitle(COMMAND_NAMES[COMMAND_IDS.CHECK_FOR_AI_SLOP])
            .setIcon(NOTE_COMPANION_ICON_ID)
            .onClick(() => this.checkNote(view))
        );
      })
    );
    workspace.onLayoutReady(() => {
      this.placePanelOnce().catch((error) =>
        logError("The AI slop check panel could not be added to the sidebar.", error)
      );
      this.sync();
    });
    plugin.register(() => {
      for (const file of [...this.open.keys()]) this.stop(file);
      workspace.containerEl.removeClass(UNOPENED_CLASS);
    });
  }

  readonly checkNote = (view: MarkdownView): void => this.run(view, false);

  readonly checkShownNote = (): void => {
    if (this.shownNote) this.run(this.shownNote, true);
  };

  readonly stopShownNote = (): void => {
    if (this.shownNote?.file) this.stop(this.shownNote.file);
  };

  readonly toggleMark = (mark: SlopMark): void => {
    if (this.shownNote) this.panes.get(this.shownNote)?.pane.toggle(mark);
  };

  readonly dismiss = (mark: SlopMark): void => this.shownCheck()?.dismiss(mark);

  readonly restoreDismissed = (): void => this.shownCheck()?.restoreDismissed();

  readonly retry = (): void => void this.shownCheck()?.retry();

  readonly checkedPaths = (): readonly string[] => [...this.open.keys()].map(({ path }) => path);

  readonly readChecked = async (path?: string): Promise<CheckedNote | null> => {
    const { vault } = this.plugin.app;
    const file = path
      ? vault.getAbstractFileByPath(
          normalizePath(toVaultRelative(path, getVaultBase(this.plugin.app)))
        )
      : this.shownNote?.file;
    if (!(file instanceof TFile)) return null;
    const saved = withPlainLineEnds(await vault.read(file));
    const check = this.open.get(file)?.check;
    if (!check) return null;
    await check.readOrRetry(saved);
    return {
      path: file.path,
      markdown: check.scoredMarkdown ?? "",
      state: check.getState(),
      openedId: [...this.panes.values()].find((shown) => shown.file === file)?.pane.openedId,
    };
  };

  private run(view: MarkdownView, isAsked: boolean): void {
    this.tryToCheck(view, isAsked).catch((error) =>
      logError("The AI slop check could not start.", error)
    );
  }

  private async tryToCheck(view: MarkdownView, isAsked: boolean): Promise<void> {
    const { app } = this.plugin;
    const { file } = view;
    if (!file) return;
    this.shownNote = view;
    await this.revealPanel();
    this.sync();
    if (this.open.has(file) || !(await ensureSlopCheck(app))) return;
    // The panel says where the text goes, so nothing is sent before someone on this device has seen it and asked for a check there.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
    if (!isAsked && app.loadLocalStorage(ACCEPTED_KEY) !== true) return;
    app.saveLocalStorage(ACCEPTED_KEY, true);
    // One click on a book-length note would send hundreds of requests, so the panel says how long it is and waits for a second one.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
    const sentences = toProse(textOf(view)).lines.length;
    if (sentences > LONG_NOTE_SENTENCES && !(isAsked && this.longNote?.file === file)) {
      this.longNote = { file, sentences };
      this.changed();
      return;
    }
    this.longNote = null;
    const check = this.checks.get(file) ?? new SlopCheck(this.client);
    this.checks.set(file, check);
    this.open.set(file, {
      check,
      readSoon: debounce(() => this.read(file), TYPING_PAUSE_MS, true),
    });
    this.sync();
  }

  private stop(file: TFile): void {
    const opened = this.open.get(file);
    opened?.readSoon.cancel();
    opened?.check.stop();
    this.open.delete(file);
    this.sync();
  }

  private shownCheck(): SlopCheck | undefined {
    const file = this.shownNote?.file;
    return file ? this.open.get(file)?.check : undefined;
  }

  private read(file: TFile): void {
    const view = [...this.panes].find(([, shown]) => shown.file === file)?.[0];
    if (view) void this.open.get(file)?.check.read(textOf(view));
  }

  private shownPanelWindows(): Window[] {
    return this.plugin.app.workspace
      .getLeavesOfType(NOTE_COMPANION_VIEWTYPE)
      .flatMap(({ view: { containerEl } }) => (containerEl.isShown() ? [containerEl.win] : []));
  }

  // Obsidian shows a panel's icon in the sidebar only after the panel has been opened, so Copilot adds it once for people who never heard of it. A panel they close stays closed.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
  private async placePanelOnce(): Promise<void> {
    const { app } = this.plugin;
    const { workspace } = app;
    if (app.loadLocalStorage(PANEL_KEY)) return;
    app.saveLocalStorage(PANEL_KEY, "added");
    if (workspace.getLeavesOfType(NOTE_COMPANION_VIEWTYPE).length > 0) return;
    await workspace
      .getRightLeaf(false)
      ?.setViewState({ type: NOTE_COMPANION_VIEWTYPE, active: false });
  }

  private syncNewDot(): void {
    const { app } = this.plugin;
    if (app.loadLocalStorage(PANEL_KEY) !== "opened" && this.shownPanelWindows().length > 0) {
      app.saveLocalStorage(PANEL_KEY, "opened");
    }
    app.workspace.containerEl.toggleClass(
      UNOPENED_CLASS,
      app.loadLocalStorage(PANEL_KEY) !== "opened"
    );
  }

  private readonly sync = (): void => {
    const { workspace } = this.plugin.app;
    const views = workspace
      .getLeavesOfType("markdown")
      .flatMap(({ view }) => (view instanceof MarkdownView ? [view] : []));
    const active = workspace.getActiveViewOfType(MarkdownView);
    if (active) this.shownNote = active;
    else if (!this.shownNote || !views.includes(this.shownNote)) {
      const recent = workspace.getMostRecentLeaf()?.view;
      this.shownNote = recent instanceof MarkdownView ? recent : null;
    }
    for (const [view, { file, pane }] of this.panes) {
      if (views.includes(view) && view.file === file && this.open.has(file)) continue;
      pane.destroy();
      this.panes.delete(view);
    }
    for (const view of views) {
      const { file } = view;
      const opened = file && this.open.get(file);
      if (!opened || this.panes.has(view)) continue;
      const pane = new SlopCheckPane(view, opened.check, {
        app: this.plugin.app,
        // A note in its own window can't be explained by a panel the reader may not see.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
        isPanelVisible: () => this.shownPanelWindows().includes(view.containerEl.win),
        onChange: this.changed,
      });
      this.panes.set(view, { file, pane });
    }
    for (const file of new Set([...this.panes.values()].map((shown) => shown.file))) {
      this.read(file);
    }
    this.syncNewDot();
    this.changed();
  };

  private readonly changed = (): void => {
    this.panel = this.panelNow();
    this.listeners.forEach((listener) => listener());
  };

  private panelNow(): SlopPanel {
    const file = this.shownNote?.file;
    if (!this.shownNote || !file) return NO_NOTE;
    const opened = this.open.get(file);
    if (opened) {
      return {
        kind: "open",
        note: file.basename,
        state: opened.check.getState(),
        openedId: this.panes.get(this.shownNote)?.pane.openedId,
      };
    }
    return {
      kind: "start",
      ...(this.longNote?.file === file && { longNote: this.longNote.sentences }),
    };
  }
}
