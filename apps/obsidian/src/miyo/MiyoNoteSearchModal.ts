import { logError, logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { getSettings, updateSetting } from "@/settings/model";
import { type App, Keymap, SuggestModal, type TFile, ToggleComponent } from "obsidian";

export const MIYO_NOTE_SEARCH_PROMPT = "Type what the note is about.";
export const MIYO_NOTE_SEARCH_NO_MATCHES = "No matching notes.";
export const MIYO_NOTE_SEARCH_NOT_REGISTERED =
  "This vault is not registered with Miyo. Register it in Miyo, then search again.";
export const MIYO_NOTE_SEARCH_UNAVAILABLE = "Miyo is unavailable. Open Miyo, then search again.";
export const AI_BOOST_SETTLE_MS = 400;
const AI_BOOST_MIN_QUERY_LENGTH = 3;

type SearchNotes = (query: string) => Promise<readonly NoteMatch[]>;

export interface NoteBooster {
  rerank(query: string, rows: readonly NoteMatch[]): Promise<readonly NoteMatch[] | null>;
  cancel(): void;
  logOpened(file: TFile): void;
}

interface ResultList {
  values: NoteMatch[] | null;
  selectedItem: number;
  setSuggestions(values: NoteMatch[]): void;
  setSelectedItem(index: number, evt: Event | null): void;
}

interface ShownResults {
  readonly query: string;
  readonly rows: readonly NoteMatch[];
  readonly miyoLatencyMs: number;
}

export class MiyoNoteSearchModal extends SuggestModal<NoteMatch> {
  private wantedQuery = "";
  private running: Promise<NoteMatch[]> | null = null;
  private shown: ShownResults | null = null;
  private boostTimer: number | undefined;
  private listVersion = 0;

  constructor(
    app: App,
    private readonly searchNotes: SearchNotes,
    private readonly booster: NoteBooster
  ) {
    super(app);
    this.setPlaceholder("Search notes by meaning...");
    this.emptyStateText = MIYO_NOTE_SEARCH_PROMPT;
    this.scope.register(["Mod"], "Enter", (evt) => {
      this.selectActiveSuggestion(evt);
      return false;
    });
  }

  onOpen(): void {
    super.onOpen();
    // The toggle sits in the search box's row, so it carries the box's divider and leaves room for Obsidian's clear button.
    // It overlaps the end padding the box keeps for that button, so a narrow window still shows most of the query.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    const boostEl = createDiv({
      cls: "-tw-ml-9 tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-border-0 tw-border-b tw-border-solid tw-border-secondary tw-pr-12 tw-text-xs tw-text-muted",
      text: "AI boost",
    });
    this.inputEl.insertAdjacentElement("afterend", boostEl);
    new ToggleComponent(boostEl)
      .setValue(getSettings().copilotSearchAiBoost)
      .setTooltip("Re-ranks results with AI")
      .onChange((on) => {
        updateSetting("copilotSearchAiBoost", on);
        this.cancelBoost();
        if (on) this.scheduleBoost();
        else if (this.shown) this.showRows(this.shown.rows);
        this.inputEl.focus();
      });
  }

  onClose(): void {
    super.onClose();
    // A search still running when the dialog closes would otherwise land as the wanted query and start AI boost.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.wantedQuery = "";
    this.cancelBoost();
  }

  getSuggestions(query: string): NoteMatch[] | Promise<NoteMatch[]> {
    // A space typed before the next word leaves the search unchanged, so the list keeps its AI boost order.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (this.shown && this.shown.query === query.trim()) {
      return this.resultList.values ?? (this.shown.rows as NoteMatch[]);
    }
    this.cancelBoost();
    this.shown = null;
    this.wantedQuery = query.trim();
    // Obsidian renders whichever search settles last, so one search runs at a time and every caller gets the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (this.running) return this.running;
    if (!this.wantedQuery) return this.showNothing(MIYO_NOTE_SEARCH_PROMPT);
    this.running = this.searchNewestQuery();
    return this.running;
  }

  renderSuggestion({ file, miyoScore, snippet, aiProbability }: NoteMatch, el: HTMLElement): void {
    el.addClass("mod-complex");
    const content = el.createDiv({ cls: "suggestion-content" });
    content.createDiv({ cls: "suggestion-title", text: file.basename });
    const folder = file.path.slice(0, Math.max(0, file.path.lastIndexOf("/")));
    if (folder) content.createDiv({ cls: "suggestion-note", text: folder });
    // Notes found only by their file name have no Miyo snippet or score to show.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (snippet) content.createDiv({ cls: "suggestion-note tw-truncate", text: snippet });
    const details = el.createDiv({ cls: "suggestion-aux tw-text-xs tw-text-muted" });
    details.createSpan({
      cls: "tw-rounded-sm tw-border tw-border-solid tw-border-border tw-bg-secondary-alt tw-px-1",
      text: file.extension.toUpperCase(),
    });
    details.createSpan({
      cls: "tw-ml-1.5",
      text: new Date(file.stat.mtime).toLocaleDateString(undefined, { dateStyle: "medium" }),
    });
    if (aiProbability !== undefined) {
      const percent = `${Math.round(aiProbability * 100)}%`;
      details.createSpan({
        cls: "tw-ml-1.5",
        text: percent,
        attr: { "aria-label": `AI boost ${percent}` },
      });
    } else if (miyoScore !== null) {
      const score = miyoScore.toFixed(2);
      details.createSpan({
        cls: "tw-ml-1.5",
        text: score,
        attr: { "aria-label": `Miyo score ${score}` },
      });
    }
  }

  onChooseSuggestion({ file }: NoteMatch, evt: MouseEvent | KeyboardEvent): void {
    this.booster.logOpened(file);
    this.app.workspace
      .getLeaf(Keymap.isModEvent(evt))
      .openFile(file)
      .catch((error) => logError(`Could not open ${file.path}`, error));
  }

  private async searchNewestQuery(): Promise<NoteMatch[]> {
    try {
      for (;;) {
        const query = this.wantedQuery;
        if (!query) return this.showNothing(MIYO_NOTE_SEARCH_PROMPT);
        try {
          const startedAt = Date.now();
          const matches = await this.searchNotes(query);
          if (query !== this.wantedQuery) continue;
          this.emptyStateText = MIYO_NOTE_SEARCH_NO_MATCHES;
          this.shown = { query, rows: matches, miyoLatencyMs: Date.now() - startedAt };
          this.scheduleBoost();
          return matches as NoteMatch[];
        } catch (error) {
          logError("Miyo note search failed", error);
          if (query !== this.wantedQuery) continue;
          // Only a vault-scoped 404 says Miyo lacks this vault; anything else is an unreachable or failing Miyo.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
          return this.showNothing(
            error instanceof MiyoRequestError && error.status === 404
              ? MIYO_NOTE_SEARCH_NOT_REGISTERED
              : MIYO_NOTE_SEARCH_UNAVAILABLE
          );
        }
      }
    } finally {
      this.running = null;
    }
  }

  private scheduleBoost(): void {
    const shown = this.shown;
    if (!shown || !getSettings().copilotSearchAiBoost) return;
    if (shown.query.length < AI_BOOST_MIN_QUERY_LENGTH) return;
    const version = this.listVersion;
    this.boostTimer = window.setTimeout(() => {
      // Every keystroke runs a search, and logging each one pushed other diagnostics out of the log that reports upload.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      logInfo("[Copilot search] Miyo", {
        queryLength: shown.query.length,
        results: shown.rows.length,
        latencyMs: shown.miyoLatencyMs,
      });
      void this.booster.rerank(shown.query, shown.rows).then((boosted) => {
        // A newer query, AI boost switched off, or a closed dialog makes the ranking stale; a failed ranking leaves the list as it was.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
        if (boosted && version === this.listVersion) this.showRows(boosted);
      });
    }, AI_BOOST_SETTLE_MS);
  }

  private cancelBoost(): void {
    this.listVersion++;
    window.clearTimeout(this.boostTimer);
    // A boost waiting for the call in flight would still send its query after a newer query, AI boost switched off, or a closed dialog.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.booster.cancel();
  }

  private get resultList(): ResultList {
    // SuggestModal has no public way to read or replace its rows or keep a highlight, so AI boost uses its result list directly.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    return (this as unknown as { chooser: ResultList }).chooser;
  }

  private showRows(rows: readonly NoteMatch[]): void {
    const list = this.resultList;
    // A row the user moved to stays highlighted; the default first-row highlight follows AI boost's best match so Enter opens it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    const highlighted = list.selectedItem > 0 ? list.values?.[list.selectedItem]?.file : undefined;
    const shown = rows.slice(0, this.limit);
    list.setSuggestions(shown);
    const index = shown.findIndex(({ file }) => file === highlighted);
    if (index > 0) list.setSelectedItem(index, null);
  }

  private showNothing(message: string): NoteMatch[] {
    this.emptyStateText = message;
    return EMPTY_MIYO_NOTE_MATCHES as NoteMatch[];
  }
}
