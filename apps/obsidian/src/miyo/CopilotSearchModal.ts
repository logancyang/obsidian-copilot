import { FULL_BLEED_MODAL_CLASS } from "@/components/modals/ReactModal";
import { logError, logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  type AiScoreTone,
  CopilotSearchDialog,
  type CopilotSearchRow,
} from "@/miyo/ui/CopilotSearchDialog";
import { renderCopilotSearchPreview } from "@/miyo/copilotSearchPreview";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { type App, Keymap, Modal, Platform, type TFile } from "obsidian";
import { createElement } from "react";
import type { Root } from "react-dom/client";

export const COPILOT_SEARCH_PLACEHOLDER = "Search notes by meaning...";
export const COPILOT_SEARCH_PROMPT = "Type what the note is about.";
export const COPILOT_SEARCH_NO_MATCHES = "No matching notes.";
export const COPILOT_SEARCH_NOT_REGISTERED =
  "This vault is not registered with Miyo. Register it in Miyo, then search again.";
export const COPILOT_SEARCH_UNAVAILABLE = "Miyo is unavailable. Open Miyo, then search again.";
export const COPILOT_SEARCH_RECENTS_LABEL = "Recently edited";
export const AI_BOOST_SETTLE_MS = 400;
const AI_BOOST_MIN_QUERY_LENGTH = 3;

type SearchNotes = (query: string) => Promise<readonly NoteMatch[]>;

export interface NoteBooster {
  rerank(query: string, rows: readonly NoteMatch[]): Promise<readonly NoteMatch[] | null>;
  cancel(): void;
  logOpened(file: TFile): void;
}

function ignore(): void {}

// In the eval sending 1,000 characters of each note, rows at 78%+ were the searched file 74% (personal vault) / 83% (test vault) of the time; 60–77% marks possible matches.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/516
const AI_SCORE_STRONG_MATCH_PERCENT = 78;
const AI_SCORE_POSSIBLE_MATCH_PERCENT = 60;

function aiScoreTone(percent: number): AiScoreTone {
  if (percent >= AI_SCORE_STRONG_MATCH_PERCENT) return "strong";
  if (percent >= AI_SCORE_POSSIBLE_MATCH_PERCENT) return "possible";
  return "weak";
}

function toRow({ file, aiScore }: NoteMatch): CopilotSearchRow {
  const percent = aiScore === undefined ? null : Math.round(aiScore * 100);
  return {
    id: file.path,
    name: file.basename,
    // Most results are Markdown notes, so only other file types carry a type badge.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    badge: file.extension === "md" ? null : file.extension.toUpperCase(),
    folder: file.path.slice(0, Math.max(0, file.path.lastIndexOf("/"))),
    // The score shown is the one the list is sorted by, so rows AI boost did not judge show none.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    score: percent === null ? null : { percent, tone: aiScoreTone(percent) },
  };
}

export class CopilotSearchModal extends Modal {
  private query = "";
  private wantedQuery = "";
  private running: Promise<void> | null = null;
  private shownQuery: string | null = null;
  private rows: readonly NoteMatch[];
  private rowViews: readonly CopilotSearchRow[];
  private emptyText = COPILOT_SEARCH_PROMPT;
  private heading: string | null = COPILOT_SEARCH_RECENTS_LABEL;
  private activeIndex = 0;
  private previewed: NoteMatch | null = null;
  private mountPreview: ((pane: HTMLElement) => () => void) | null = null;
  private root: Root | null = null;
  private settleTimer: number | undefined;
  private settled: Promise<void> = Promise.resolve();
  private wake: () => void = ignore;

  constructor(
    app: App,
    private readonly searchNotes: SearchNotes,
    private readonly booster: NoteBooster,
    private readonly recentFiles: readonly NoteMatch[]
  ) {
    super(app);
    this.rows = recentFiles;
    this.rowViews = recentFiles.map(toRow);
    this.modalEl.addClass(FULL_BLEED_MODAL_CLASS, "copilot-search-dialog");
    this.scope.register([], "ArrowDown", () => this.moveHighlight(1));
    this.scope.register([], "ArrowUp", () => this.moveHighlight(-1));
    this.scope.register([], "Enter", (evt) => this.chooseFromKeyboard(evt));
    this.scope.register(["Mod"], "Enter", (evt) => this.chooseFromKeyboard(evt));
  }

  onOpen(): void {
    this.root = createPluginRoot(this.contentEl, this.app);
    this.render();
  }

  onClose(): void {
    // A search still running when the dialog closes would otherwise land as the wanted query and start AI boost.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.wantedQuery = "";
    this.dropPendingWork();
    this.root?.unmount();
    this.root = null;
  }

  search(query: string): Promise<void> {
    this.query = query;
    const wanted = query.trim();
    // A space typed before the next word leaves the search unchanged, so the list and the work for it carry on.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (wanted === this.wantedQuery && (this.running || wanted === this.shownQuery)) {
      this.render();
      return this.running ?? Promise.resolve();
    }
    this.wantedQuery = wanted;
    this.shownQuery = null;
    this.dropPendingWork();
    if (!wanted) {
      this.show(this.recentFiles, COPILOT_SEARCH_PROMPT, COPILOT_SEARCH_RECENTS_LABEL);
      return Promise.resolve();
    }
    // A keystroke that returned to the query Miyo was still answering cancelled that query's pause and left its list loading, so the pause restarts with every keystroke.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
    this.settled = new Promise((done) => {
      this.settleTimer = window.setTimeout(done, AI_BOOST_SETTLE_MS);
    });
    // Rows render whichever search settles last, so one search runs at a time and every caller waits for the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    this.running ??= this.searchNewestQuery();
    this.render();
    return this.running;
  }

  private get loading(): boolean {
    return this.running !== null && this.wantedQuery !== "";
  }

  private render(): void {
    this.updatePreview(this.rows[this.activeIndex] ?? null);
    this.root?.render(
      createElement(CopilotSearchDialog, {
        query: this.query,
        placeholder: COPILOT_SEARCH_PLACEHOLDER,
        rows: this.rowViews,
        heading: this.heading,
        activeIndex: this.activeIndex,
        loading: this.loading,
        emptyText: this.emptyText,
        modKey: Platform.isMacOS ? "⌘" : "Ctrl",
        mountPreview: this.mountPreview,
        onQueryChange: (query) => void this.search(query),
        onClear: () => void this.search(""),
        onHighlight: (index) => this.highlight(index),
        onChoose: (index, event) => this.choose(index, event.nativeEvent),
      })
    );
  }

  private updatePreview(row: NoteMatch | null): void {
    if (row === this.previewed) return;
    this.previewed = row;
    this.mountPreview = row
      ? (pane) => {
          const rendering = new AbortController();
          renderCopilotSearchPreview(this.app, pane, row, rendering.signal).catch((error) =>
            logError(`Could not preview ${row.file.path}`, error)
          );
          return () => rendering.abort();
        }
      : null;
  }

  private highlight(index: number): void {
    this.activeIndex = index;
    this.render();
  }

  private moveHighlight(step: number): false {
    if (this.rows.length > 0) {
      this.highlight((this.activeIndex + step + this.rows.length) % this.rows.length);
    }
    return false;
  }

  private chooseFromKeyboard(evt: KeyboardEvent): false {
    // While the typed query loads, the dimmed list still holds the previous query's rows, and Enter would open one of them.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (!this.loading) this.choose(this.activeIndex, evt);
    return false;
  }

  private choose(index: number, evt: MouseEvent | KeyboardEvent): void {
    const row = this.rows[index];
    if (!row) return;
    this.close();
    this.booster.logOpened(row.file);
    this.app.workspace
      .getLeaf(Keymap.isModEvent(evt))
      .openFile(row.file)
      .catch((error) => logError(`Could not open ${row.file.path}`, error));
  }

  private show(rows: readonly NoteMatch[], emptyText: string, heading: string | null = null): void {
    this.rows = rows;
    this.rowViews = rows.map(toRow);
    this.emptyText = emptyText;
    this.heading = heading;
    this.activeIndex = 0;
    this.render();
  }

  private async searchNewestQuery(): Promise<void> {
    try {
      for (;;) {
        const query = this.wantedQuery;
        if (!query) return;
        try {
          const rows = await this.rankNotes(query);
          if (query !== this.wantedQuery) continue;
          this.shownQuery = query;
          return this.show(rows, COPILOT_SEARCH_NO_MATCHES);
        } catch (error) {
          logError("Copilot search failed", error);
          if (query !== this.wantedQuery) continue;
          // Only a vault-scoped 404 says Miyo lacks this vault; anything else is an unreachable or failing Miyo.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
          return this.show(
            EMPTY_MIYO_NOTE_MATCHES,
            error instanceof MiyoRequestError && error.status === 404
              ? COPILOT_SEARCH_NOT_REGISTERED
              : COPILOT_SEARCH_UNAVAILABLE
          );
        }
      }
    } finally {
      this.running = null;
      this.render();
    }
  }

  private async rankNotes(query: string): Promise<readonly NoteMatch[]> {
    const startedAt = Date.now();
    const matches = await this.searchNotes(query);
    if (query !== this.wantedQuery) return matches;
    const miyoLatencyMs = Date.now() - startedAt;
    // Showing Miyo's order and then re-sorting it moved rows under the user, and a short query's list showing at once made the first query's list change twice, so every query's list waits for the typing to settle.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
    await this.untilQueryChanges(this.settled);
    if (query !== this.wantedQuery) return matches;
    // Every keystroke runs a search, and logging each one pushed other diagnostics out of the log that reports upload.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    logInfo("[Copilot search] Miyo", {
      queryLength: query.length,
      results: matches.length,
      latencyMs: miyoLatencyMs,
    });
    // An empty list or a query this short gives AI boost nothing useful to rank, so it shows in Miyo's order.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (matches.length === 0 || query.length < AI_BOOST_MIN_QUERY_LENGTH) return matches;
    return (await this.untilQueryChanges(this.booster.rerank(query, matches))) ?? matches;
  }

  private untilQueryChanges<T>(work: Promise<T>): Promise<T | undefined> {
    return Promise.race([
      work,
      new Promise<undefined>((done) => {
        this.wake = () => done(undefined);
      }),
    ]);
  }

  private dropPendingWork(): void {
    window.clearTimeout(this.settleTimer);
    this.wake();
    // A boost waiting for the call in flight would still send its query after a newer query or a closed dialog.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.booster.cancel();
  }
}
