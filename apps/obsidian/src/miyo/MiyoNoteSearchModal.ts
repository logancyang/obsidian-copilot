import { logError } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import { EMPTY_MIYO_NOTE_MATCHES, searchNotesWithMiyo } from "@/miyo/searchNotesWithMiyo";
import { getSettings } from "@/settings/model";
import { type App, Keymap, SuggestModal, type TFile } from "obsidian";

export const MIYO_NOTE_SEARCH_PROMPT = "Type what the note is about.";
export const MIYO_NOTE_SEARCH_NO_MATCHES = "No matching notes.";
export const MIYO_NOTE_SEARCH_NOT_REGISTERED =
  "This vault is not registered with Miyo. Register it in Miyo, then search again.";
export const MIYO_NOTE_SEARCH_UNAVAILABLE = "Miyo is unavailable. Open Miyo, then search again.";

type SearchNotes = (query: string) => Promise<readonly TFile[]>;

export class MiyoNoteSearchModal extends SuggestModal<TFile> {
  private wantedQuery = "";
  private running: Promise<TFile[]> | null = null;

  constructor(
    app: App,
    private readonly searchNotes: SearchNotes = (query) =>
      searchNotesWithMiyo(app, query, getSettings())
  ) {
    super(app);
    this.setPlaceholder("Search notes by meaning...");
    this.emptyStateText = MIYO_NOTE_SEARCH_PROMPT;
  }

  getSuggestions(query: string): TFile[] | Promise<TFile[]> {
    this.wantedQuery = query.trim();
    // Obsidian renders whichever search settles last, so one search runs at a time and every caller gets the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (this.running) return this.running;
    if (!this.wantedQuery) return this.showNothing(MIYO_NOTE_SEARCH_PROMPT);
    this.running = this.searchNewestQuery();
    return this.running;
  }

  renderSuggestion(file: TFile, el: HTMLElement): void {
    const content = el.createDiv({ cls: "suggestion-content" });
    content.createDiv({ cls: "suggestion-title", text: file.basename });
    content.createDiv({ cls: "suggestion-note", text: file.path });
  }

  onChooseSuggestion(file: TFile, evt: MouseEvent | KeyboardEvent): void {
    this.app.workspace
      .getLeaf(Keymap.isModEvent(evt))
      .openFile(file)
      .catch((error) => logError(`Could not open ${file.path}`, error));
  }

  private async searchNewestQuery(): Promise<TFile[]> {
    try {
      for (;;) {
        const query = this.wantedQuery;
        if (!query) return this.showNothing(MIYO_NOTE_SEARCH_PROMPT);
        try {
          const files = await this.searchNotes(query);
          if (query !== this.wantedQuery) continue;
          this.emptyStateText = MIYO_NOTE_SEARCH_NO_MATCHES;
          return files as TFile[];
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

  private showNothing(message: string): TFile[] {
    this.emptyStateText = message;
    return EMPTY_MIYO_NOTE_MATCHES as TFile[];
  }
}
