import { AppContext } from "@/context";
import { verifyEntitlement, type EntitlementFeature } from "@/entitlement";
import { CopilotSearchModal } from "@/miyo/CopilotSearchModal";
import { AiBooster } from "@/miyo/searchBoost/reranker";
import { createCopilotSearch, recentlyEditedFiles } from "@/miyo/searchNotesWithMiyo";
import {
  COPILOT_SEARCH_UPSELL_TITLE,
  CopilotSearchSetupModal,
  CopilotSearchUpsellModal,
  openCopilotSearch,
} from "@/miyo/openCopilotSearch";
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
const mockCopilotSearch = jest.fn();
const mockRecentFiles = [{ file: { path: "Inbox.md" }, miyoScore: null, snippet: null }];
jest.mock("@/miyo/searchNotesWithMiyo", () => ({
  indexSearchableFiles: jest.fn(() => mockSearchableFiles),
  createCopilotSearch: jest.fn(() => mockCopilotSearch),
  recentlyEditedFiles: jest.fn(() => mockRecentFiles),
}));

const mockBooster = { rerank: jest.fn(), cancel: jest.fn(), logOpened: jest.fn() };
jest.mock("@/miyo/searchBoost/reranker", () => ({
  AiBooster: jest.fn(() => mockBooster),
}));

const mockOpenSearch = jest.fn();
jest.mock("@/miyo/CopilotSearchModal", () => ({
  COPILOT_SEARCH_PLACEHOLDER: "Search notes by meaning...",
  CopilotSearchModal: jest.fn(() => ({ open: mockOpenSearch })),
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
const rerankClient = { broca: jest.fn() };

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

describe("openCopilotSearch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    openedModals.length = 0;
    mockValidateLicenseKey.mockResolvedValue({ isValid: undefined });
  });

  describe("CopilotSearchUpsellModal", () => {
    describe("renderContent()", () => {
      it("pitches Copilot search under the Supporter preview title with plan and license key actions", () => {
        const modal = new CopilotSearchUpsellModal(app);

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

  describe("CopilotSearchSetupModal", () => {
    describe("renderContent()", () => {
      function renderSetup(): CopilotSearchSetupModal {
        const modal = new CopilotSearchSetupModal(app);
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

  describe("openCopilotSearch()", () => {
    it("opens the search dialog for a Supporter, with AI boost and the recently edited files sharing the search's file index, and counts the use in the license check", async () => {
      await signIn(["miyo_note_search"]);

      await openCopilotSearch(app, rerankClient);

      expect(createCopilotSearch).toHaveBeenCalledWith(app, mockSearchableFiles);
      expect(AiBooster).toHaveBeenCalledWith(app, mockSearchableFiles, rerankClient);
      expect(recentlyEditedFiles).toHaveBeenCalledWith(mockSearchableFiles.files);
      expect(CopilotSearchModal).toHaveBeenCalledWith(
        app,
        { search: mockCopilotSearch, booster: mockBooster, recentFiles: mockRecentFiles },
        null,
        "all"
      );
      expect(mockOpenSearch).toHaveBeenCalled();
      expect(mockValidateLicenseKey).toHaveBeenCalledWith(app, { trigger: "miyo_note_search" });
      expect(openedModals).toHaveLength(0);
    });

    it("on desktop, opens the search window with the home's chats, actions, teammates and projects beside the notes, with the type its caller picked (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", async () => {
      await signIn(["miyo_note_search"]);
      const home = {
        chats: jest.fn(),
        actions: jest.fn(),
        teammates: jest.fn(),
        projects: jest.fn(),
      };

      await openCopilotSearch(app, rerankClient, home, "chats");

      expect(CopilotSearchModal).toHaveBeenCalledWith(
        app,
        { search: mockCopilotSearch, booster: mockBooster, recentFiles: mockRecentFiles },
        home,
        "chats"
      );
      expect(mockOpenSearch).toHaveBeenCalled();
    });

    it.each([
      { who: "a free user with Miyo", features: null, enableMiyo: true },
      { who: "a free user without Miyo", features: null, enableMiyo: false },
      { who: "a Plus user", features: ["multi_agent"] as EntitlementFeature[], enableMiyo: true },
    ])(
      "opens desktop search for $who without indexing notes, starting AI boost or checking a license online (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)",
      async ({ features, enableMiyo }) => {
        await signIn(features);
        setSettings({ enableMiyo });
        const home = {
          chats: jest.fn(),
          actions: jest.fn(),
          teammates: jest.fn(),
          projects: jest.fn(),
        };

        await openCopilotSearch(app, rerankClient, home, "chats");

        expect(CopilotSearchModal).toHaveBeenCalledWith(app, null, home, "chats");
        expect(mockOpenSearch).toHaveBeenCalled();
        expect(openedModals).toHaveLength(0);
        expect(indexSearchableFiles).not.toHaveBeenCalled();
        expect(AiBooster).not.toHaveBeenCalled();
        expect(mockValidateLicenseKey).not.toHaveBeenCalled();
      }
    );

    it("on desktop, opens the window with Miyo's setup under Notes, without indexing files, when Miyo is not set up in Copilot (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", async () => {
      await signIn(["miyo_note_search"]);
      setSettings({ enableMiyo: false });
      const home = {
        chats: jest.fn(),
        actions: jest.fn(),
        teammates: jest.fn(),
        projects: jest.fn(),
      };

      await openCopilotSearch(app, rerankClient, home, "chats");

      expect(CopilotSearchModal).toHaveBeenCalledWith(app, "setup", home, "chats");
      expect(indexSearchableFiles).not.toHaveBeenCalled();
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
      "keeps the mobile notes-only preview locked for $who (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)",
      async ({ features, enableMiyo }) => {
        await signIn(features);
        setSettings({ enableMiyo });

        await openCopilotSearch(app, rerankClient);

        expect(openedModals).toEqual([
          expect.objectContaining({ title: COPILOT_SEARCH_UPSELL_TITLE }),
        ]);
        expect(CopilotSearchModal).not.toHaveBeenCalled();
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

        await openCopilotSearch(app, rerankClient);

        expect(openedModals).toEqual([expect.any(CopilotSearchSetupModal)]);
        expect(indexSearchableFiles).not.toHaveBeenCalled();
        expect(CopilotSearchModal).not.toHaveBeenCalled();
      }
    );
  });
});
