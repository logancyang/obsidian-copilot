import { cn } from "@/lib/utils";
import { logError, logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { type App, Keymap, SuggestModal, type TFile } from "obsidian";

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

interface ShownResults {
  readonly query: string;
  readonly rows: readonly NoteMatch[];
}

function ignore(): void {}

// In the eval sending 1,000 characters of each note, rows at 78%+ were the searched file 74% (personal vault) / 83% (test vault) of the time; 60–77% marks possible matches.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/516
const AI_SCORE_STRONG_MATCH_PERCENT = 78;
const AI_SCORE_POSSIBLE_MATCH_PERCENT = 60;

// Obsidian's light-theme green and yellow read at about 2:1 on white, so the light theme darkens them toward the text color.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/516
function aiScoreColor(percent: number): string {
  if (percent >= AI_SCORE_STRONG_MATCH_PERCENT) {
    return "tw-text-success [.theme-light_&]:tw-text-[color:color-mix(in_srgb,var(--text-success)_50%,var(--text-normal))]";
  }
  if (percent >= AI_SCORE_POSSIBLE_MATCH_PERCENT) {
    return "tw-text-[color:var(--color-yellow)] [.theme-light_&]:tw-text-[color:color-mix(in_srgb,var(--color-yellow)_50%,var(--text-normal))]";
  }
  return "tw-text-muted";
}

export class MiyoNoteSearchModal extends SuggestModal<NoteMatch> {
  private wantedQuery = "";
  private running: Promise<NoteMatch[]> | null = null;
  private shown: ShownResults | null = null;
  private endSettle: () => void = ignore;
  private wake: () => void = ignore;

  constructor(
    app: App,
    private readonly searchNotes: SearchNotes,
    private readonly booster: NoteBooster
  ) {
    super(app);
    this.setPlaceholder("Search notes by meaning...");
    this.emptyStateText = MIYO_NOTE_SEARCH_PROMPT;
    this.modalEl.addClass("copilot-search-prompt");
    this.scope.register(["Mod"], "Enter", (evt) => {
      this.selectActiveSuggestion(evt);
      return false;
    });
  }

  onClose(): void {
    super.onClose();
    // A search still running when the dialog closes would otherwise land as the wanted query and start AI boost.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.wantedQuery = "";
    this.dropPendingWork();
  }

  getSuggestions(query: string): NoteMatch[] | Promise<NoteMatch[]> {
    const wanted = query.trim();
    // A space typed before the next word leaves the search unchanged, so the list and the work for it carry on.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (this.running && wanted === this.wantedQuery) return this.running;
    if (!this.running && wanted === this.shown?.query) return this.shown.rows as NoteMatch[];
    this.wantedQuery = wanted;
    this.shown = null;
    this.dropPendingWork();
    this.setBusy(wanted !== "");
    if (!wanted) return this.showNothing(MIYO_NOTE_SEARCH_PROMPT);
    // Obsidian renders whichever search settles last, so one search runs at a time and every caller gets the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    this.running ??= this.searchNewestQuery();
    return this.running;
  }

  renderSuggestion({ file, snippet, aiScore }: NoteMatch, el: HTMLElement): void {
    el.addClass("mod-complex");
    const content = el.createDiv({ cls: "suggestion-content tw-flex-1" });
    const title = content.createDiv({ cls: "suggestion-title tw-flex tw-items-center tw-gap-1.5" });
    title.createSpan({ cls: "tw-truncate", text: file.basename });
    // Most results are Markdown notes, so only other file types carry a type badge.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (file.extension !== "md") {
      title.createSpan({
        cls: "tw-shrink-0 tw-rounded-sm tw-border tw-border-solid tw-border-border tw-bg-modifier-hover tw-px-1 tw-text-ui-smaller tw-text-muted",
        text: file.extension.toUpperCase(),
      });
    }
    // The score shown is the one the list is sorted by, so rows AI boost did not judge show none.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (aiScore !== undefined) {
      const percent = Math.round(aiScore * 100);
      const score = `${percent}%`;
      title.createSpan({
        cls: cn("tw-ml-auto tw-shrink-0 tw-pl-2 tw-text-ui-smaller", aiScoreColor(percent)),
        text: score,
        attr: { "aria-label": `AI boost relevance ${score}` },
      });
    }
    const folder = file.path.slice(0, Math.max(0, file.path.lastIndexOf("/")));
    if (folder) content.createDiv({ cls: "suggestion-note", text: folder });
    // Notes found only by their file name have no Miyo snippet to show.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (snippet) content.createDiv({ cls: "suggestion-note tw-truncate", text: snippet });
  }

  selectSuggestion(value: NoteMatch, evt: MouseEvent | KeyboardEvent): void {
    // While the typed query loads, the dimmed list still holds the previous query's rows, and Enter would open one of them.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (this.running && evt instanceof KeyboardEvent) return;
    super.selectSuggestion(value, evt);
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
          const rows = await this.rankNotes(query);
          if (query !== this.wantedQuery) continue;
          this.emptyStateText = MIYO_NOTE_SEARCH_NO_MATCHES;
          this.shown = { query, rows };
          return rows as NoteMatch[];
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
      this.setBusy(false);
    }
  }

  private async rankNotes(query: string): Promise<readonly NoteMatch[]> {
    const startedAt = Date.now();
    // An empty list or a query this short gives AI boost nothing useful to rank, so it shows as soon as Miyo answers.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    const settled =
      query.length < AI_BOOST_MIN_QUERY_LENGTH
        ? null
        : new Promise<void>((done) => {
            this.endSettle = done;
            window.setTimeout(done, AI_BOOST_SETTLE_MS);
          });
    const matches = await this.searchNotes(query);
    if (!settled || matches.length === 0 || query !== this.wantedQuery) return matches;
    const miyoLatencyMs = Date.now() - startedAt;
    // Showing Miyo's order and then re-sorting it moved rows under the user, so the list waits for AI boost and changes once per query.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    await this.untilQueryChanges(settled);
    if (query !== this.wantedQuery) return matches;
    // Every keystroke runs a search, and logging each one pushed other diagnostics out of the log that reports upload.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    logInfo("[Copilot search] Miyo", {
      queryLength: query.length,
      results: matches.length,
      latencyMs: miyoLatencyMs,
    });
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
    // A query typed back to its earlier text before Miyo answers resumes that search, which would otherwise wait forever on a cancelled settle.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.endSettle();
    this.wake();
    // A boost waiting for the call in flight would still send its query after a newer query or a closed dialog.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    this.booster.cancel();
  }

  private setBusy(busy: boolean): void {
    this.modalEl.setAttribute("aria-busy", String(busy));
  }

  private showNothing(message: string): NoteMatch[] {
    this.emptyStateText = message;
    return EMPTY_MIYO_NOTE_MATCHES as NoteMatch[];
  }
}
