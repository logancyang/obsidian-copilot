import { FullBleedReactModal } from "@/components/modals/ReactModal";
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
  createLocalSearch,
  indexSearchableFiles,
  recentlyEditedFiles,
} from "@/miyo/searchNotesWithMiyo";
import { CopilotSearchSetupDialog, type CopilotSearchType } from "@/miyo/ui/CopilotSearchDialog";
import { getSettings } from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { type App, Platform } from "obsidian";
import { createElement, type ReactElement } from "react";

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
  const miyo = shouldUseMiyo(getSettings());
  // The mobile command has no desktop search sources and needs a remote Miyo connection.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1113
  if (!home && !miyo) {
    new CopilotSearchSetupModal(app).open();
    return;
  }
  const files = indexSearchableFiles(app);
  new CopilotSearchModal(
    app,
    {
      // Without Miyo the vault stays searchable and no remote scoring is available.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1143
      ...(miyo
        ? {
            search: createCopilotSearch(app, files),
            booster: new AiBooster(app, files, rerankClient),
          }
        : { search: createLocalSearch(app, files), booster: null }),
      recentFiles: recentlyEditedFiles(files.files),
    },
    home,
    type
  ).open();
}
