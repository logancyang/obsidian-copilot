import { AppContext } from "@/context";
import { verifyEntitlement, type EntitlementFeature } from "@/entitlement";
import { MiyoNoteSearchModal } from "@/miyo/MiyoNoteSearchModal";
import { AiBooster } from "@/miyo/searchBoost/reranker";
import { createNoteSearch, recentlyEditedFiles } from "@/miyo/searchNotesWithMiyo";
import {
  MIYO_NOTE_SEARCH_UPSELL_TITLE,
  MiyoNoteSearchUpsellModal,
  openMiyoNoteSearch,
} from "@/miyo/openMiyoNoteSearch";
import { verifyCachedEntitlement } from "@/plusUtils";
import { setSettings } from "@/settings/model";
import { render, screen } from "@testing-library/react";
import { type App, Notice } from "obsidian";
import React from "react";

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
  MiyoNoteSearchModal: jest.fn(() => ({ open: mockOpenSearch })),
}));

const openedModals: Array<{ title?: string }> = [];
jest.mock("@/components/modals/ReactModal", () => ({
  ReactModal: class {
    constructor(
      public app: unknown,
      public title?: string
    ) {}
    open(): void {
      openedModals.push(this);
    }
  },
}));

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
      { who: "a Plus user without the preview", features: ["multi_agent"] as EntitlementFeature[] },
      { who: "a free user", features: null },
    ])(
      "shows the Supporter preview upsell instead of searching for $who (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)",
      async ({ features }) => {
        await signIn(features);

        await openMiyoNoteSearch(app, rerankClient);

        expect(openedModals).toEqual([
          expect.objectContaining({ title: MIYO_NOTE_SEARCH_UPSELL_TITLE }),
        ]);
        expect(MiyoNoteSearchModal).not.toHaveBeenCalled();
      }
    );

    it("tells a Supporter to connect Miyo instead of opening an empty search dialog after Miyo is disconnected (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
      await signIn(["miyo_note_search"]);
      setSettings({ enableMiyo: false });

      await openMiyoNoteSearch(app, rerankClient);

      expect(Notice).toHaveBeenCalledWith("Connect Miyo in Copilot settings to search notes.");
      expect(MiyoNoteSearchModal).not.toHaveBeenCalled();
    });
  });
});
