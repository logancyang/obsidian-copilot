import { FullBleedReactModal, ReactModal } from "@/components/modals/ReactModal";
import { SupporterPreviewUpsell } from "@/components/modals/SupporterPreviewUpsell";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import {
  COPILOT_SEARCH_PLACEHOLDER,
  type CopilotSearchHome,
  CopilotSearchModal,
} from "@/miyo/CopilotSearchModal";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { AiBooster, type RerankClient } from "@/miyo/searchBoost/reranker";
import {
  createCopilotSearch,
  indexSearchableFiles,
  recentlyEditedFiles,
} from "@/miyo/searchNotesWithMiyo";
import { CopilotSearchSetupDialog, type CopilotSearchType } from "@/miyo/ui/CopilotSearchDialog";
import { ensureEntitlement, hasVerifiedFeature } from "@/plusUtils";
import { getSettings } from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { type App, Platform } from "obsidian";
import { createElement, type ReactElement } from "react";

export const COPILOT_SEARCH_UPSELL_TITLE = "Copilot search is a preview for Supporters";

const COPILOT_SEARCH_POINTS = [
  "Type an idea, a question, or a half-remembered phrase",
  "Open any match in the current tab or a new one",
  "Searches only this vault, through your own Miyo",
];

export class CopilotSearchUpsellModal extends ReactModal {
  constructor(app: App) {
    super(app, COPILOT_SEARCH_UPSELL_TITLE);
  }

  protected renderContent(close: () => void): ReactElement {
    return createElement(SupporterPreviewUpsell, {
      description:
        "Find a note by what it is about, even when you can't remember its name or the words in it. Miyo lists the matching notes, most relevant first.",
      points: COPILOT_SEARCH_POINTS,
      medium: "miyo_note_search_dialog",
      onClose: close,
    });
  }
}

export class CopilotSearchSetupModal extends FullBleedReactModal {
  constructor(app: App) {
    super(app);
    this.modalEl.addClass("copilot-search-dialog");
  }

  protected renderContent(close: () => void): ReactElement {
    return createElement(CopilotSearchSetupDialog, {
      placeholder: COPILOT_SEARCH_PLACEHOLDER,
      remote: Platform.isMobile,
      miyoDownloadUrl: createProductUrl(PRODUCT_URLS.MIYO, "miyo_note_search_dialog"),
      onSetUp: (event) => {
        const ownerWindow = event.currentTarget.win;
        close();
        openCopilotSettings(this.app, ownerWindow, "miyo");
      },
    });
  }
}

export async function openCopilotSearch(
  app: App,
  rerankClient: RerankClient,
  home: CopilotSearchHome | null = null,
  type: CopilotSearchType = "all"
): Promise<void> {
  // Copilot search is a Supporter preview; the command stays in the palette and explains the preview instead.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
  const unlocked = await ensureEntitlement(app, "miyo_note_search", () =>
    hasVerifiedFeature("miyo_note_search")
  );
  const miyoSetUp = shouldUseMiyo(getSettings());
  // On the new home the window also finds chats, actions, teammates and projects, so without notes to search its Notes group holds Miyo's setup instead of the window being replaced; a license without Copilot search gets the same group, which needs no words of its own.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  if (home && (!unlocked || !miyoSetUp)) {
    new CopilotSearchModal(app, "set-up-miyo", home, type).open();
    return;
  }
  if (!unlocked) {
    new CopilotSearchUpsellModal(app).open();
    return;
  }
  // Copilot search finds notes through Miyo, so without it the dialog guides the user to set Miyo up instead of searching.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1113
  if (!miyoSetUp) {
    new CopilotSearchSetupModal(app).open();
    return;
  }
  const files = indexSearchableFiles(app);
  new CopilotSearchModal(
    app,
    {
      search: createCopilotSearch(app, files),
      booster: new AiBooster(app, files, rerankClient),
      recentFiles: recentlyEditedFiles(files.files),
    },
    home,
    type
  ).open();
}
