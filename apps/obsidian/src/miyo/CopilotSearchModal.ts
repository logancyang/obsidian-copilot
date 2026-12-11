import { FULL_BLEED_MODAL_CLASS } from "@/components/modals/ReactModal";
import { logError, logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  type AiScoreTone,
  CopilotSearchDialog,
  type CopilotSearchEntry,
  type CopilotSearchGroup,
  type CopilotSearchRow,
} from "@/miyo/ui/CopilotSearchDialog";
import { renderCopilotSearchPreview } from "@/miyo/copilotSearchPreview";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { openCopilotSettings } from "@/settings/openSettings";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { type App, Keymap, Modal, Platform, type TFile } from "obsidian";
import { createElement } from "react";
import type { Root } from "react-dom/client";

export const COPILOT_SEARCH_PLACEHOLDER = "Search notes by meaning...";
export const COPILOT_SEARCH_HOME_PLACEHOLDER = "Search chats, notes and actions...";
const COPILOT_SEARCH_HOME_NO_NOTES_PLACEHOLDER = "Search chats and actions...";
export const COPILOT_SEARCH_PROMPT = "Type what the note is about.";
export const COPILOT_SEARCH_NO_MATCHES = "No matching notes.";
export const COPILOT_SEARCH_NOT_REGISTERED =
  "This vault is not registered with Miyo. Register it in Miyo, then search again.";
export const COPILOT_SEARCH_UNAVAILABLE = "Miyo is unavailable. Open Miyo, then search again.";
export const COPILOT_SEARCH_RECENTS_LABEL = "Recently edited";
export const COPILOT_SEARCH_NO_RESULTS = "No results.";
export const AI_BOOST_SETTLE_MS = 400;
const AI_BOOST_MIN_QUERY_LENGTH = 3;

export interface NoteBooster {
  rerank(query: string, rows: readonly NoteMatch[]): Promise<readonly NoteMatch[] | null>;
  cancel(): void;
  logOpened(file: TFile): void;
}

export interface NoteSearch {
  readonly search: (query: string) => Promise<readonly NoteMatch[]>;
  readonly booster: NoteBooster;
  readonly recentFiles: readonly NoteMatch[];
}

export type MissingNotes = "set-up-miyo" | "hidden";

export interface CopilotSearchHome {
  chats(query: string): readonly CopilotSearchEntry[];
  actions(query: string): readonly CopilotSearchEntry[];
}

function ignore(): void {}

const EMPTY_ENTRIES: readonly CopilotSearchEntry[] = Object.freeze([]);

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
  private chats = EMPTY_ENTRIES;
  private actions = EMPTY_ENTRIES;
  private entries = EMPTY_ENTRIES;

  private readonly noteSearch: NoteSearch | null;
  private readonly missingNotes: MissingNotes | null;

  constructor(
    app: App,
    notes: NoteSearch | MissingNotes,
    private readonly home: CopilotSearchHome | null = null
  ) {
    super(app);
    this.noteSearch = typeof notes === "string" ? null : notes;
    this.missingNotes = typeof notes === "string" ? notes : null;
    this.showEntries("");
    this.rows = this.recentFiles;
    this.rowViews = this.rows.map(toRow);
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
    this.showEntries(wanted);
    const noteSearch = this.noteSearch;
    if (!wanted || !noteSearch) {
      this.show(this.recentFiles, COPILOT_SEARCH_PROMPT, COPILOT_SEARCH_RECENTS_LABEL);
      return Promise.resolve();
    }
    // On the new home the previous query's notes would sit under this query's chats and could be opened by mistake, so placeholders stand in until this query's notes land.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if (this.home) this.setRows(EMPTY_MIYO_NOTE_MATCHES);
    // A keystroke that returned to the query Miyo was still answering cancelled that query's pause and left its list loading, so the pause restarts with every keystroke.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
    this.settled = new Promise((done) => {
      this.settleTimer = window.setTimeout(done, AI_BOOST_SETTLE_MS);
    });
    // Rows render whichever search settles last, so one search runs at a time and every caller waits for the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    this.running ??= this.searchNewestQuery(noteSearch);
    this.render();
    return this.running;
  }

  private get recentFiles(): readonly NoteMatch[] {
    return this.noteSearch?.recentFiles ?? EMPTY_MIYO_NOTE_MATCHES;
  }

  private get placeholder(): string {
    if (!this.home) return COPILOT_SEARCH_PLACEHOLDER;
    // A license without Copilot search gets no Notes group, so the search box does not offer notes either.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    return this.missingNotes === "hidden"
      ? COPILOT_SEARCH_HOME_NO_NOTES_PLACEHOLDER
      : COPILOT_SEARCH_HOME_PLACEHOLDER;
  }

  private get loading(): boolean {
    return this.running !== null && this.wantedQuery !== "";
  }

  private showEntries(query: string): void {
    if (!this.home) return;
    this.chats = this.home.chats(query);
    this.actions = this.home.actions(query);
    this.entries = query ? [...this.chats, ...this.actions] : [...this.actions, ...this.chats];
    this.activeIndex = 0;
  }

  private groups(): readonly CopilotSearchGroup[] | undefined {
    if (!this.home) return undefined;
    const typed = this.wantedQuery !== "";
    // A section with nothing for the typed words would make the arrow keys and the eye pass over it, so it is left out.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    const actions: CopilotSearchGroup | null =
      this.actions.length > 0 ? { heading: "Actions", content: { entries: this.actions } } : null;
    const chats: CopilotSearchGroup | null =
      this.chats.length > 0
        ? { heading: typed ? "Chats" : "Recent chats", content: { entries: this.chats } }
        : null;
    const groups = typed
      ? [chats, actions, this.notesGroup(typed)]
      : [actions, chats, this.notesGroup(typed)];
    return groups.filter((group): group is CopilotSearchGroup => group !== null);
  }

  private notesGroup(typed: boolean): CopilotSearchGroup | null {
    // A license without Copilot search still finds chats and actions on the new home; a Notes group it could never fill would only be noise.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if (this.missingNotes === "hidden") return null;
    if (this.missingNotes === "set-up-miyo") {
      return {
        heading: "Notes",
        content: {
          miyoSetup: {
            remote: Platform.isMobile,
            downloadUrl: createProductUrl(PRODUCT_URLS.MIYO, "miyo_note_search_dialog"),
            onSetUp: (event) => {
              const ownerWindow = event.currentTarget.win;
              this.close();
              openCopilotSettings(this.app, ownerWindow, "miyo");
            },
          },
        },
      };
    }
    if (this.loading) return { heading: "Notes", content: { loading: true } };
    if (this.rowViews.length > 0) {
      return { heading: this.heading ?? "Notes", content: { notes: this.rowViews } };
    }
    return typed && this.emptyText !== COPILOT_SEARCH_NO_MATCHES
      ? { heading: "Notes", content: { message: this.emptyText } }
      : null;
  }

  private render(): void {
    const entry = this.entries[this.activeIndex] ?? null;
    this.updatePreview(entry ? null : (this.rows[this.activeIndex - this.entries.length] ?? null));
    this.root?.render(
      createElement(CopilotSearchDialog, {
        query: this.query,
        placeholder: this.placeholder,
        rows: this.rowViews,
        heading: this.heading,
        activeIndex: this.activeIndex,
        loading: this.loading,
        emptyText: this.home ? COPILOT_SEARCH_NO_RESULTS : this.emptyText,
        modKey: Platform.isMacOS ? "⌘" : "Ctrl",
        mountPreview: this.mountPreview,
        onQueryChange: (query) => void this.search(query),
        onClear: () => void this.search(""),
        onHighlight: (index) => this.highlight(index),
        onChoose: (index, event) => this.choose(index, event.nativeEvent),
        groups: this.groups(),
        previewEntry: entry,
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
    const count = this.entries.length + this.rows.length;
    if (count > 0) this.highlight((this.activeIndex + step + count) % count);
    return false;
  }

  private chooseFromKeyboard(evt: KeyboardEvent): boolean {
    // The Miyo setup buttons are reached with Tab, and Enter on one of them must press it rather than run the highlighted row.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if ((evt.target as Element).closest("a, button")) return true;
    // While the typed query loads, the dimmed list still holds the previous query's rows, and Enter would open one of them; the new home's list holds only this query's rows.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (!this.loading || this.home) this.choose(this.activeIndex, evt);
    return false;
  }

  private choose(index: number, evt: MouseEvent | KeyboardEvent): void {
    const entry = this.entries[index];
    if (entry) {
      this.close();
      entry.run(this.containerEl.win);
      return;
    }
    const row = this.rows[index - this.entries.length];
    if (!row) return;
    this.close();
    this.noteSearch?.booster.logOpened(row.file);
    this.app.workspace
      .getLeaf(Keymap.isModEvent(evt))
      .openFile(row.file)
      .catch((error) => logError(`Could not open ${row.file.path}`, error));
  }

  private setRows(rows: readonly NoteMatch[]): void {
    this.rows = rows;
    this.rowViews = rows.map(toRow);
  }

  private show(rows: readonly NoteMatch[], emptyText: string, heading: string | null = null): void {
    this.setRows(rows);
    this.emptyText = emptyText;
    this.heading = heading;
    // On the new home the notes land below rows the user may already be on, so the highlight stays where it was.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if (!this.home) this.activeIndex = 0;
    this.render();
  }

  private async searchNewestQuery(noteSearch: NoteSearch): Promise<void> {
    try {
      for (;;) {
        const query = this.wantedQuery;
        if (!query) return;
        try {
          const rows = await this.rankNotes(noteSearch, query);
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

  private async rankNotes(
    { search, booster }: NoteSearch,
    query: string
  ): Promise<readonly NoteMatch[]> {
    const startedAt = Date.now();
    const matches = await search(query);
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
    return (await this.untilQueryChanges(booster.rerank(query, matches))) ?? matches;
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
    this.noteSearch?.booster.cancel();
  }
}
