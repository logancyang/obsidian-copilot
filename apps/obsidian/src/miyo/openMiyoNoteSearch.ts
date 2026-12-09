import { ReactModal } from "@/components/modals/ReactModal";
import { SupporterPreviewUpsell } from "@/components/modals/SupporterPreviewUpsell";
import { MiyoNoteSearchModal } from "@/miyo/MiyoNoteSearchModal";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { AiBooster, type RerankClient } from "@/miyo/searchBoost/reranker";
import {
  createNoteSearch,
  indexSearchableFiles,
  recentlyEditedFiles,
} from "@/miyo/searchNotesWithMiyo";
import { ensureEntitlement, hasVerifiedFeature } from "@/plusUtils";
import { getSettings } from "@/settings/model";
import { type App, Notice } from "obsidian";
import { createElement, type ReactElement } from "react";

export const MIYO_NOTE_SEARCH_UPSELL_TITLE = "Copilot search is a preview for Supporters";

const MIYO_NOTE_SEARCH_POINTS = [
  "Type an idea, a question, or a half-remembered phrase",
  "Open any match in the current tab or a new one",
  "Searches only this vault, through your own Miyo",
];

export class MiyoNoteSearchUpsellModal extends ReactModal {
  constructor(app: App) {
    super(app, MIYO_NOTE_SEARCH_UPSELL_TITLE);
  }

  protected renderContent(close: () => void): ReactElement {
    return createElement(SupporterPreviewUpsell, {
      description:
        "Find a note by what it is about, even when you can't remember its name or the words in it. Miyo lists the matching notes, most relevant first.",
      points: MIYO_NOTE_SEARCH_POINTS,
      medium: "miyo_note_search_dialog",
      onClose: close,
    });
  }
}

export async function openMiyoNoteSearch(app: App, rerankClient: RerankClient): Promise<void> {
  // Note search is a Supporter preview; the command stays in the palette and explains the preview instead.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
  const unlocked = await ensureEntitlement(app, "miyo_note_search", () =>
    hasVerifiedFeature("miyo_note_search")
  );
  if (!unlocked) {
    new MiyoNoteSearchUpsellModal(app).open();
    return;
  }
  // Miyo can be disconnected after load, or unreachable on mobile without a remote URL; an empty dialog would look like a search with no matches.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
  if (!shouldUseMiyo(getSettings())) {
    new Notice("Connect Miyo in Copilot settings to search notes.");
    return;
  }
  const files = indexSearchableFiles(app);
  new MiyoNoteSearchModal(
    app,
    createNoteSearch(app, files),
    new AiBooster(app, files, rerankClient),
    recentlyEditedFiles(files.files)
  ).open();
}
