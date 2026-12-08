import { logError } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  createNoteSearch,
  EMPTY_MIYO_NOTE_MATCHES,
  type NoteMatch,
} from "@/miyo/searchNotesWithMiyo";
import { type App, Keymap, SuggestModal } from "obsidian";

export const MIYO_NOTE_SEARCH_PROMPT = "Type what the note is about.";
export const MIYO_NOTE_SEARCH_NO_MATCHES = "No matching notes.";
export const MIYO_NOTE_SEARCH_NOT_REGISTERED =
  "This vault is not registered with Miyo. Register it in Miyo, then search again.";
export const MIYO_NOTE_SEARCH_UNAVAILABLE = "Miyo is unavailable. Open Miyo, then search again.";

type SearchNotes = (query: string) => Promise<readonly NoteMatch[]>;

export class MiyoNoteSearchModal extends SuggestModal<NoteMatch> {
  private wantedQuery = "";
  private running: Promise<NoteMatch[]> | null = null;

  constructor(
    app: App,
    private readonly searchNotes: SearchNotes = createNoteSearch(app)
  ) {
    super(app);
    this.setPlaceholder("Search notes by meaning...");
    this.emptyStateText = MIYO_NOTE_SEARCH_PROMPT;
    this.scope.register(["Mod"], "Enter", (evt) => {
      this.selectActiveSuggestion(evt);
      return false;
    });
  }

  getSuggestions(query: string): NoteMatch[] | Promise<NoteMatch[]> {
    this.wantedQuery = query.trim();
    // Obsidian renders whichever search settles last, so one search runs at a time and every caller gets the newest query's results.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (this.running) return this.running;
    if (!this.wantedQuery) return this.showNothing(MIYO_NOTE_SEARCH_PROMPT);
    this.running = this.searchNewestQuery();
    return this.running;
  }

  renderSuggestion({ file, snippet }: NoteMatch, el: HTMLElement): void {
    el.addClass("mod-complex");
    const content = el.createDiv({ cls: "suggestion-content" });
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
    const folder = file.path.slice(0, Math.max(0, file.path.lastIndexOf("/")));
    if (folder) content.createDiv({ cls: "suggestion-note", text: folder });
    // Notes found only by their file name have no Miyo snippet to show.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (snippet) content.createDiv({ cls: "suggestion-note tw-truncate", text: snippet });
  }

  onChooseSuggestion({ file }: NoteMatch, evt: MouseEvent | KeyboardEvent): void {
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
          const matches = await this.searchNotes(query);
          if (query !== this.wantedQuery) continue;
          this.emptyStateText = MIYO_NOTE_SEARCH_NO_MATCHES;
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

  private showNothing(message: string): NoteMatch[] {
    this.emptyStateText = message;
    return EMPTY_MIYO_NOTE_MATCHES as NoteMatch[];
  }
}
