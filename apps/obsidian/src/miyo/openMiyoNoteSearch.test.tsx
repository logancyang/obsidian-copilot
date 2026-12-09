import { AppContext } from "@/context";
import { verifyEntitlement, type EntitlementFeature } from "@/entitlement";
import { MiyoNoteSearchModal } from "@/miyo/MiyoNoteSearchModal";
import { AiBooster } from "@/miyo/searchBoost/reranker";
import { createNoteSearch, recentlyEditedFiles } from "@/miyo/searchNotesWithMiyo";
import {
  MIYO_NOTE_SEARCH_UPSELL_TITLE,
  MiyoNoteSearchSetupModal,
  MiyoNoteSearchUpsellModal,
  openMiyoNoteSearch,
} from "@/miyo/openMiyoNoteSearch";
import { indexSearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { verifyCachedEntitlement } from "@/plusUtils";
import { setSettings } from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { fireEvent, render, screen } from "@testing-library/react";
import { type App, Platform } from "obsidian";
import React from "react";

const SETUP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1113";

jest.mock("@/entitlement");

const mockValidateLicenseKey = jest.fn<Promise<unknown>, [unknown, Record<string, unknown>]>();
jest.mock("@/LLMProviders/brevilabsClient", () => ({
  BrevilabsClient: {
    getInstance: () => ({
      validateLicenseKey: (app: unknown, context: Record<string, unknown>) =>
        mockValidateLicenseKey(app, context),
    }),
  },
}));

const mockSearchableFiles = { files: [], matchFileNames: jest.fn() };
const mockNoteSearch = jest.fn();
const mockRecentFiles = [{ file: { path: "Inbox.md" }, miyoScore: null, snippet: null }];
jest.mock("@/miyo/searchNotesWithMiyo", () => ({
  indexSearchableFiles: jest.fn(() => mockSearchableFiles),
  createNoteSearch: jest.fn(() => mockNoteSearch),
  recentlyEditedFiles: jest.fn(() => mockRecentFiles),
}));

const mockBooster = { rerank: jest.fn(), cancel: jest.fn(), logOpened: jest.fn() };
jest.mock("@/miyo/searchBoost/reranker", () => ({
  AiBooster: jest.fn(() => mockBooster),
}));

const mockOpenSearch = jest.fn();
jest.mock("@/miyo/MiyoNoteSearchModal", () => ({
  MIYO_NOTE_SEARCH_PLACEHOLDER: "Search notes by meaning...",
  MiyoNoteSearchModal: jest.fn(() => ({ open: mockOpenSearch })),
}));

jest.mock("@/settings/openSettings", () => ({ openCopilotSettings: jest.fn() }));

const openedModals: Array<{ title?: string }> = [];
jest.mock("@/components/modals/ReactModal", () => {
  class ReactModal {
    modalClasses: string[] = [];
    modalEl = { addClass: (...classes: string[]) => this.modalClasses.push(...classes) };
    close = jest.fn();
    constructor(
      public app: unknown,
      public title?: string,
      modalClass?: string
    ) {
      if (modalClass) this.modalClasses.push(modalClass);
    }
    open(): void {
      openedModals.push(this);
    }
  }
  return {
    ReactModal,
    FullBleedReactModal: class extends ReactModal {
      constructor(app: unknown, title?: string) {
        super(app, title, "copilot-modal-full-bleed");
      }
    },
  };
});

const app = {} as App;
const rerankClient = { rerank: jest.fn() };

async function signIn(features: EntitlementFeature[] | null): Promise<void> {
  setSettings({
    userId: "user-1",
    plusLicenseKey: "license-key",
    entitlementToken: "",
    enableMiyo: true,
    miyoServerUrl: "",
  });
  await verifyCachedEntitlement();
  if (!features) return;
  jest.mocked(verifyEntitlement).mockResolvedValue({
    user_id: "user-1",
    plan: "supporter",
    tier: "plus",
    features,
    iat: 0,
    exp: 9_999_999_999,
  });
  setSettings({ entitlementToken: "stored-entitlement-token" });
  await verifyCachedEntitlement();
}

describe("openMiyoNoteSearch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    openedModals.length = 0;
    mockValidateLicenseKey.mockResolvedValue({ isValid: undefined });
  });

  describe("MiyoNoteSearchUpsellModal", () => {
    describe("renderContent()", () => {
      it("pitches Copilot search under the Supporter preview title with plan and license key actions", () => {
        const modal = new MiyoNoteSearchUpsellModal(app);

        render(
          <AppContext.Provider value={app}>{modal["renderContent"](jest.fn())}</AppContext.Provider>
        );

        expect(modal).toMatchObject({ title: "Copilot search is a preview for Supporters" });
        expect(screen.getByText(/Find a note by what it is about/)).toBeTruthy();
        expect(screen.getByRole("button", { name: /See plans/ })).toBeTruthy();
        expect(
          screen.getByRole("button", { name: "Already a Supporter? Enter your license key" })
        ).toBeTruthy();
      });
    });
  });

  describe("MiyoNoteSearchSetupModal", () => {
    describe("renderContent()", () => {
      function renderSetup(): MiyoNoteSearchSetupModal {
        const modal = new MiyoNoteSearchSetupModal(app);
        render(
          <AppContext.Provider value={app}>
            {modal["renderContent"](modal.close)}
          </AppContext.Provider>
        );
        return modal;
      }

      it(`opens in the Copilot search dialog's frame on guidance that Copilot search needs Miyo, with Download Miyo tracked as the Copilot search dialog (${SETUP_ISSUE})`, () => {
        const modal = renderSetup();

        expect(modal).toMatchObject({
          modalClasses: ["copilot-modal-full-bleed", "copilot-search-dialog"],
        });
        expect(screen.getByText("Copilot search needs Miyo")).toBeTruthy();
        expect(
          screen.getByText(/^Download Miyo, then connect it in Copilot settings/)
        ).toBeTruthy();
        expect(screen.getByRole("link", { name: "Download Miyo" }).getAttribute("href")).toBe(
          "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=miyo_note_search_dialog"
        );
      });

      it(`closes the dialog and opens Copilot's Miyo settings from Set up in Copilot (${SETUP_ISSUE})`, () => {
        const modal = renderSetup();

        fireEvent.click(screen.getByRole("button", { name: "Set up in Copilot" }));

        expect(modal.close).toHaveBeenCalledTimes(1);
        expect(openCopilotSettings).toHaveBeenCalledWith(app, window, "miyo");
      });

      it(`asks for a remote Miyo server on mobile, where Miyo can't run on the device (${SETUP_ISSUE})`, () => {
        const wasMobile = Platform.isMobile;
        Platform.isMobile = true;
        try {
          renderSetup();
        } finally {
          Platform.isMobile = wasMobile;
        }

        expect(screen.getByText(/^On mobile, connect to Miyo on a remote server/)).toBeTruthy();
      });
    });
  });

  describe("openMiyoNoteSearch()", () => {
    it("opens the search dialog for a Supporter, with AI boost and the recently edited files sharing the search's file index, and counts the use in the license check", async () => {
      await signIn(["miyo_note_search"]);

      await openMiyoNoteSearch(app, rerankClient);

      expect(createNoteSearch).toHaveBeenCalledWith(app, mockSearchableFiles);
      expect(AiBooster).toHaveBeenCalledWith(app, mockSearchableFiles, rerankClient);
      expect(recentlyEditedFiles).toHaveBeenCalledWith(mockSearchableFiles.files);
      expect(MiyoNoteSearchModal).toHaveBeenCalledWith(
        app,
        mockNoteSearch,
        mockBooster,
        mockRecentFiles
      );
      expect(mockOpenSearch).toHaveBeenCalled();
      expect(mockValidateLicenseKey).toHaveBeenCalledWith(app, { trigger: "miyo_note_search" });
      expect(openedModals).toHaveLength(0);
    });

    it.each([
      {
        who: "a Plus user without the preview",
        features: ["multi_agent"] as EntitlementFeature[],
        enableMiyo: true,
      },
      { who: "a free user", features: null, enableMiyo: true },
      { who: "a free user without Miyo connected", features: null, enableMiyo: false },
    ])(
      "shows the Supporter preview upsell instead of searching for $who (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)",
      async ({ features, enableMiyo }) => {
        await signIn(features);
        setSettings({ enableMiyo });

        await openMiyoNoteSearch(app, rerankClient);

        expect(openedModals).toEqual([
          expect.objectContaining({ title: MIYO_NOTE_SEARCH_UPSELL_TITLE }),
        ]);
        expect(MiyoNoteSearchModal).not.toHaveBeenCalled();
      }
    );

    it.each([
      { state: "Miyo is not connected", settings: { enableMiyo: false } },
      {
        state: "a remote Miyo has no server address",
        settings: { miyoConnectionMode: "remote" as const, miyoServerUrl: "" },
      },
    ])(
      `opens the Copilot search dialog on Miyo setup guidance, without indexing files, when $state (${SETUP_ISSUE})`,
      async ({ settings }) => {
        await signIn(["miyo_note_search"]);
        setSettings(settings);

        await openMiyoNoteSearch(app, rerankClient);

        expect(openedModals).toEqual([expect.any(MiyoNoteSearchSetupModal)]);
        expect(indexSearchableFiles).not.toHaveBeenCalled();
        expect(MiyoNoteSearchModal).not.toHaveBeenCalled();
      }
    );
  });
});
