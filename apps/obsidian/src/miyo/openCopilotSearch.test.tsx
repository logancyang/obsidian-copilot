import { AppContext } from "@/context";
import { CopilotSearchModal } from "@/miyo/CopilotSearchModal";
import { AiBooster } from "@/miyo/searchBoost/reranker";
import { CopilotSearchSetupModal, openCopilotSearch } from "@/miyo/openCopilotSearch";
import { indexSearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { setSettings } from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

const SETUP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1113";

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
const mockLocalSearch = jest.fn();
const mockCopilotSearch = jest.fn();
const mockRecentFiles = [{ file: { path: "Inbox.md" }, miyoScore: null, snippet: null }];
jest.mock("@/miyo/searchNotesWithMiyo", () => ({
  indexSearchableFiles: jest.fn(() => mockSearchableFiles),
  createLocalSearch: jest.fn(() => mockLocalSearch),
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

describe("openCopilotSearch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    openedModals.length = 0;
    setSettings({ enableMiyo: true, miyoServerUrl: "", miyoConnectionMode: "local" });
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

      it(`guides mobile users to a remote Miyo server in the search dialog (${SETUP_ISSUE})`, () => {
        const modal = renderSetup();

        expect(modal).toMatchObject({
          modalClasses: ["copilot-modal-full-bleed", "copilot-search-dialog"],
        });
        expect(screen.getByText("Copilot search needs Miyo")).toBeTruthy();
        expect(screen.getByText(/^On mobile, connect to Miyo on a remote server/)).toBeTruthy();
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
    });
  });

  describe("openCopilotSearch()", () => {
    const home = {
      chats: jest.fn(),
      actions: jest.fn(),
      teammates: jest.fn(),
      projects: jest.fn(),
    };
    it("on desktop, opens the search window with the home's chats, actions, teammates and projects beside the notes, with the type its caller picked (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", () => {
      openCopilotSearch(app, rerankClient, home, "chats");

      expect(CopilotSearchModal).toHaveBeenCalledWith(
        app,
        { search: mockCopilotSearch, booster: mockBooster, recentFiles: mockRecentFiles },
        home,
        "chats"
      );
      expect(mockOpenSearch).toHaveBeenCalled();
    });

    it.each([true, false])(
      "gives free desktop users Notes without online validation, with Miyo configured %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)",
      (enableMiyo) => {
        setSettings({ enableMiyo });

        openCopilotSearch(app, rerankClient, home);
        expect(CopilotSearchModal).toHaveBeenCalledWith(
          app,
          {
            search: enableMiyo ? mockCopilotSearch : mockLocalSearch,
            booster: enableMiyo ? mockBooster : null,
            recentFiles: mockRecentFiles,
          },
          home,
          "all"
        );
        expect(mockOpenSearch).toHaveBeenCalled();
        expect(mockValidateLicenseKey).not.toHaveBeenCalled();
        if (!enableMiyo) expect(AiBooster).not.toHaveBeenCalled();
      }
    );
    it("lets a free mobile user search notes with remote Miyo (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", () => {
      setSettings({ miyoConnectionMode: "remote", miyoServerUrl: "https://example.com" });
      openCopilotSearch(app, rerankClient);
      expect(mockOpenSearch).toHaveBeenCalled();
      expect(mockValidateLicenseKey).not.toHaveBeenCalled();
    });
    it.each([
      { state: "Miyo is not connected", settings: { enableMiyo: false } },
      {
        state: "a remote Miyo has no server address",
        settings: { miyoConnectionMode: "remote" as const, miyoServerUrl: "" },
      },
    ])(
      `opens the Copilot search dialog on Miyo setup guidance, without indexing files, when $state (${SETUP_ISSUE})`,
      ({ settings }) => {
        setSettings(settings);

        openCopilotSearch(app, rerankClient);

        expect(openedModals).toEqual([expect.any(CopilotSearchSetupModal)]);
        expect(indexSearchableFiles).not.toHaveBeenCalled();
        expect(CopilotSearchModal).not.toHaveBeenCalled();
      }
    );
  });
});
