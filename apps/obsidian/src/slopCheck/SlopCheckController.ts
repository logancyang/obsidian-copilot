import { COMMAND_ICONS, COMMAND_IDS, COMMAND_NAMES } from "@/constants";
import { logError } from "@/logger";
import { slopMarksField } from "@/slopCheck/NoteMarks";
import type { JevClient } from "@/slopCheck/jev";
import { SlopCheck } from "@/slopCheck/SlopCheck";
import { withSlopCheckAccess } from "@/slopCheck/slopCheckAccess";
import { SlopCheckPane } from "@/slopCheck/SlopCheckPane";
import { debounce, MarkdownView, type Debouncer, type Plugin, TFile } from "obsidian";

const TYPING_PAUSE_MS = 1000;

interface OpenCheck {
  check: SlopCheck;
  startsExpanded: boolean;
  readSoon: Debouncer<[], void>;
}

const textOf = (view: MarkdownView) => view.getViewData().replace(/\r\n?/g, "\n");

export class SlopCheckController {
  private readonly checks = new WeakMap<TFile, SlopCheck>();
  private readonly open = new Map<TFile, OpenCheck>();
  private readonly panes = new Map<MarkdownView, { file: TFile; pane: SlopCheckPane }>();

  constructor(
    private readonly plugin: Plugin,
    private readonly client: JevClient
  ) {}

  start(): void {
    const { plugin } = this;
    const { vault, workspace } = plugin.app;
    plugin.registerEditorExtension(slopMarksField);
    plugin.registerEvent(workspace.on("layout-change", this.sync));
    plugin.registerEvent(workspace.on("file-open", this.sync));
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
            .setIcon(COMMAND_ICONS[COMMAND_IDS.CHECK_FOR_AI_SLOP] ?? null)
            .setChecked(this.open.has(view.file))
            .onClick(() => this.toggle(view))
        );
      })
    );
    plugin.register(() => {
      for (const file of [...this.open.keys()]) this.close(file);
    });
  }

  toggle(view: MarkdownView): void {
    const { file } = view;
    if (!file) return;
    if (this.open.has(file)) {
      this.close(file);
      return;
    }
    withSlopCheckAccess(this.plugin.app, (isFirstCheck) => this.show(file, isFirstCheck)).catch(
      (error) => logError("The AI slop check could not start.", error)
    );
  }

  private show(file: TFile, startsExpanded: boolean): void {
    const check = this.checks.get(file) ?? new SlopCheck(this.client);
    this.checks.set(file, check);
    this.open.set(file, {
      check,
      startsExpanded,
      readSoon: debounce(() => this.read(file), TYPING_PAUSE_MS, true),
    });
    this.sync();
  }

  private close(file: TFile): void {
    const opened = this.open.get(file);
    opened?.readSoon.cancel();
    opened?.check.stop();
    this.open.delete(file);
    this.sync();
  }

  private read(file: TFile): void {
    const view = [...this.panes].find(([, shown]) => shown.file === file)?.[0];
    if (view) void this.open.get(file)?.check.read(textOf(view));
  }

  private readonly sync = (): void => {
    const views = this.plugin.app.workspace
      .getLeavesOfType("markdown")
      .flatMap(({ view }) => (view instanceof MarkdownView ? [view] : []));
    for (const [view, { file, pane }] of this.panes) {
      if (views.includes(view) && view.file === file && this.open.has(file)) continue;
      pane.destroy();
      this.panes.delete(view);
    }
    for (const view of views) {
      const { file } = view;
      const opened = file && this.open.get(file);
      if (!opened) continue;
      const shown = this.panes.get(view);
      if (shown) shown.pane.render();
      else {
        const pane = new SlopCheckPane(view, opened.check, {
          app: this.plugin.app,
          startsExpanded: opened.startsExpanded,
          onClose: () => this.close(file),
        });
        this.panes.set(view, { file, pane });
      }
      this.read(file);
    }
  };
}
