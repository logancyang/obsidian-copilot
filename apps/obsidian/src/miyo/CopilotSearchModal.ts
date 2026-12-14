import { FULL_BLEED_MODAL_CLASS } from "@/components/modals/ReactModal";
import { logError, logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  type AiScoreTone,
  CopilotSearchDialog,
  type CopilotSearchEntry,
  type CopilotSearchGroup,
  type CopilotSearchRow,
  type CopilotSearchType,
} from "@/miyo/ui/CopilotSearchDialog";
import { renderCopilotSearchPreview } from "@/miyo/copilotSearchPreview";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { openCopilotSettings } from "@/settings/openSettings";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { type App, Keymap, Modal, Platform, type TFile } from "obsidian";
import { createElement } from "react";
import type { Root } from "react-dom/client";

export const COPILOT_SEARCH_PLACEHOLDER = "Search notes by meaning...";
export const COPILOT_SEARCH_TYPE_PLACEHOLDERS: Record<CopilotSearchType, string> = {
  all: "Search notes, chats and more...",
  notes: "Search notes...",
  chats: "Search chats...",
  actions: "Search actions...",
  teammates: "Search teammates...",
  projects: "Search projects...",
};
export const COPILOT_SEARCH_PROMPT = "Type what the note is about.";
export const COPILOT_SEARCH_NO_MATCHES = "No matching notes.";
export const COPILOT_SEARCH_NOT_REGISTERED =
  "This vault is not registered with Miyo. Register it in Miyo, then search again.";
export const COPILOT_SEARCH_UNAVAILABLE = "Miyo is unavailable. Open Miyo, then search again.";
export const COPILOT_SEARCH_RECENTS_LABEL = "Recently edited";
export const COPILOT_SEARCH_NO_RESULTS = "No results.";
export const AI_BOOST_SETTLE_MS = 400;
const AI_BOOST_MIN_QUERY_LENGTH = 3;
// Over 74 searches graded under the Jev scorer, a cut at 10% hides 5% of related notes and 65% of useless ones, while a cut at 30% would hide 20% of related notes; a new scorer needs a new number.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1147
export const NOTE_MATCH_MIN_PERCENT = 10;
// With nothing typed, All is a starting point that shows a few of each kind above Copilot's actions.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
const ALL_RECENT_NOTES_SHOWN = 3;
const ALL_RECENT_CHATS_SHOWN = 4;
// All shows a few of each type so every type is in view; picking a type lists every match.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
const ALL_MATCHES_SHOWN = 5;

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

export interface CopilotSearchHome {
  chats(query: string): readonly CopilotSearchEntry[];
  actions(query: string): readonly CopilotSearchEntry[];
  teammates(query: string): readonly CopilotSearchEntry[];
  projects(query: string): readonly CopilotSearchEntry[];
}

type SearchOption = CopilotSearchEntry | NoteMatch;

interface ShownList {
  readonly groups: readonly CopilotSearchGroup[];
  readonly options: readonly SearchOption[];
}

const ENTRY_GROUPS = [
  ["chats", "Chats"],
  ["actions", "Actions"],
  ["teammates", "Teammates"],
  ["projects", "Projects"],
] as const;

function ignore(): void {}

function isEntry(option: SearchOption): option is CopilotSearchEntry {
  return "run" in option;
}

function scoredUnderCut({ aiScore }: NoteMatch): boolean {
  return aiScore !== undefined && Math.round(aiScore * 100) < NOTE_MATCH_MIN_PERCENT;
}

// Over 74 graded searches of a real vault, 92% of rows at 80%+ and 56% of rows at 40–79% were useful; below that, 8%.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1147
const AI_SCORE_STRONG_MATCH_PERCENT = 80;
const AI_SCORE_POSSIBLE_MATCH_PERCENT = 40;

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
  private shown: ShownList;
  private readonly noteSearch: NoteSearch | null;
  private readonly showNotes: boolean;

  constructor(
    app: App,
    notes: NoteSearch | "setup" | null,
    private readonly home: CopilotSearchHome | null = null,
    private type: CopilotSearchType = "all"
  ) {
    super(app);
    // A missing preview must hide even recent files and Miyo setup, which would otherwise promise unavailable note search.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1143
    this.noteSearch = notes === "setup" ? null : notes;
    this.showNotes = notes !== null;
    if (!this.showNotes && type === "notes") this.type = "all";
    this.rows = this.recentFiles;
    this.rowViews = this.rows.map(toRow);
    this.shown = this.listShown();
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
    if (!this.noteSearch) return this.searchWantedQuery();
    // A keystroke that returned to the query Miyo was still answering cancelled that query's pause and left its list loading, so the pause restarts with every keystroke.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
    this.settled = new Promise((done) => {
      this.settleTimer = window.setTimeout(done, AI_BOOST_SETTLE_MS);
    });
    return this.searchWantedQuery();
  }

  private searchWantedQuery(): Promise<void> {
    const noteSearch = this.noteSearch;
    if (!this.wantedQuery || !noteSearch) {
      this.keepNotes(this.recentFiles, COPILOT_SEARCH_PROMPT, COPILOT_SEARCH_RECENTS_LABEL);
      this.showList();
      return Promise.resolve();
    }
    // A type that does not search notes answers from the device on every keystroke, and a type picked again shows the notes already found for the words.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if (!this.searchesNotes || this.wantedQuery === this.shownQuery) {
      this.showList();
      return Promise.resolve();
    }
    // Rows render whichever search settles last, so one search runs at a time and every caller waits for the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    this.running ??= this.searchNewestQuery(noteSearch);
    this.render();
    return this.running;
  }

  private pickType(type: CopilotSearchType): void {
    if (type === this.type) return;
    this.type = type;
    void this.searchWantedQuery();
  }

  private get recentFiles(): readonly NoteMatch[] {
    return this.noteSearch?.recentFiles ?? EMPTY_MIYO_NOTE_MATCHES;
  }

  private get searchesNotes(): boolean {
    return !this.home || this.type === "all" || this.type === "notes";
  }

  private get loading(): boolean {
    return this.running !== null && this.wantedQuery !== "" && this.searchesNotes;
  }

  private get options(): readonly SearchOption[] {
    return this.home ? this.shown.options : this.rows;
  }

  private listShown(): ShownList {
    const home = this.home;
    if (!home) return { groups: [], options: [] };
    const query = this.wantedQuery;
    const groups: CopilotSearchGroup[] = [];
    const options: SearchOption[] = [];
    const addEntries = (heading: string | null, entries: readonly CopilotSearchEntry[]) => {
      if (entries.length === 0) return;
      groups.push({ heading, content: { entries } });
      options.push(...entries);
    };
    const addNotes = (heading: string | null, shownCount = Infinity) => {
      const group = this.notesGroup(heading, shownCount);
      if (!group) return;
      groups.push(group.group);
      options.push(...group.notes);
    };
    if (this.type === "notes") {
      addNotes(null);
    } else if (this.type !== "all") {
      addEntries(
        query ? null : this.type === "chats" ? "Recent chats" : null,
        home[this.type](query)
      );
    } else {
      // Notes lead All, but Miyo's setup opens nothing and is waited on by nothing, so it comes last.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
      if (this.noteSearch) addNotes("Notes", query ? ALL_MATCHES_SHOWN : ALL_RECENT_NOTES_SHOWN);
      if (query) {
        for (const [type, heading] of ENTRY_GROUPS) {
          addEntries(heading, home[type](query).slice(0, ALL_MATCHES_SHOWN));
        }
      } else {
        addEntries("Recent chats", home.chats("").slice(0, ALL_RECENT_CHATS_SHOWN));
        addEntries("Actions", home.actions(""));
      }
      if (this.showNotes && !this.noteSearch) addNotes("Notes");
    }
    return { groups, options };
  }

  private notesGroup(
    heading: string | null,
    shownCount: number
  ): { group: CopilotSearchGroup; notes: readonly NoteMatch[] } | null {
    if (!this.noteSearch) {
      return { group: { heading, content: { miyoSetup: this.miyoSetup() } }, notes: [] };
    }
    // Only a score says a note is unrelated, so a note AI boost failed to score stays listed as it is today.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    const notes = this.rows.filter((row) => !scoredUnderCut(row)).slice(0, shownCount);
    if (notes.length === 0) {
      return this.wantedQuery && this.emptyText !== COPILOT_SEARCH_NO_MATCHES
        ? { group: { heading, content: { message: this.emptyText } }, notes }
        : null;
    }
    // Notes alone with nothing typed lists the recently edited notes newest first, so each row says when it was edited.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    const edited = this.type === "notes" && !this.wantedQuery;
    const rows = notes.map((note) =>
      edited
        ? { ...toRow(note), time: formatCompactRelativeTime(note.file.stat.mtime) }
        : toRow(note)
    );
    return { group: { heading: this.heading ?? heading, content: { notes: rows } }, notes };
  }

  private miyoSetup() {
    return {
      remote: Platform.isMobile,
      downloadUrl: createProductUrl(PRODUCT_URLS.MIYO, "miyo_note_search_dialog"),
      onSetUp: (event: React.MouseEvent<HTMLButtonElement>) => {
        const ownerWindow = event.currentTarget.win;
        this.close();
        openCopilotSettings(this.app, ownerWindow, "miyo");
      },
    };
  }

  private render(): void {
    const option = this.options[this.activeIndex] ?? null;
    this.updatePreview(option && !isEntry(option) ? option : null);
    this.root?.render(
      createElement(CopilotSearchDialog, {
        query: this.query,
        showNotes: this.showNotes,
        placeholder: !this.home
          ? COPILOT_SEARCH_PLACEHOLDER
          : !this.showNotes && this.type === "all"
            ? "Search chats, actions and more..."
            : COPILOT_SEARCH_TYPE_PLACEHOLDERS[this.type],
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
        groups: this.home ? this.shown.groups : undefined,
        previewEntry: option && isEntry(option) ? option : null,
        type: this.home ? this.type : undefined,
        onTypeChange: (type) => this.pickType(type),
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
    const count = this.options.length;
    if (count > 0) this.highlight((this.activeIndex + step + count) % count);
    return false;
  }

  private chooseFromKeyboard(evt: KeyboardEvent): boolean {
    // The Miyo setup buttons are reached with Tab, and Enter on one of them must press it rather than run the highlighted row.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if ((evt.target as Element).closest("a, button")) return true;
    // While the typed query loads, the list still holds the previous query's rows, and Enter would open one of them.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (!this.loading) this.choose(this.activeIndex, evt);
    return false;
  }

  private choose(index: number, evt: MouseEvent | KeyboardEvent): void {
    const row = this.options[index];
    if (!row) return;
    this.close();
    if (isEntry(row)) {
      row.run(this.containerEl.win);
      return;
    }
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

  private keepNotes(
    rows: readonly NoteMatch[],
    emptyText: string,
    heading: string | null = null
  ): void {
    this.setRows(rows);
    this.emptyText = emptyText;
    this.heading = heading;
  }

  private show(rows: readonly NoteMatch[], emptyText: string): void {
    this.keepNotes(rows, emptyText);
    // A note search that lands after the user picked a type without notes is kept for the typed words, not shown.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    if (this.searchesNotes) this.showList();
  }

  private showList(): void {
    this.activeIndex = 0;
    // On the new home the list is replaced in one step once every searched type has answered, so nothing moves while the user reads it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    this.shown = this.listShown();
    this.render();
  }

  private async searchNewestQuery(noteSearch: NoteSearch): Promise<void> {
    try {
      for (;;) {
        const query = this.wantedQuery;
        if (!query || !this.searchesNotes) return;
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
