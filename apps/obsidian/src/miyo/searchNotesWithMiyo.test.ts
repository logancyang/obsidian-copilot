import type { MiyoSearchResult } from "@/miyo/MiyoClient";
import { MIYO_SEARCH_CANDIDATE_LIMIT } from "@/miyo/searchWithoutMissingFolders";
import {
  EMPTY_MIYO_NOTE_MATCHES,
  MIYO_NOTE_SEARCH_TIMEOUT_MS,
  searchNotesWithMiyo,
} from "@/miyo/searchNotesWithMiyo";
import { getSettings, type CopilotSettings } from "@/settings/model";
import { type App, TFile } from "obsidian";

const mockResolveBaseUrl = jest.fn();
const mockSearch = jest.fn();

jest.mock("@/miyo/MiyoClient", () => ({
  MiyoClient: jest.fn().mockImplementation(() => ({
    resolveBaseUrl: (...args: unknown[]) => mockResolveBaseUrl(...args) as unknown,
    search: (...args: unknown[]) => mockSearch(...args) as unknown,
  })),
}));

jest.mock("@/settings/model", () => ({
  ...jest.requireActual<typeof import("@/settings/model")>("@/settings/model"),
  getSettings: jest.fn(),
}));

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  return new TFileConstructor(path);
}

function chunk(path: string, score: number): MiyoSearchResult {
  return { id: `${path}#${score}`, path, score };
}

function vaultWith(files: TFile[]): App {
  const byPath = new Map(files.map((file) => [file.path, file]));
  return {
    vault: {
      getName: () => "Vault",
      getAbstractFileByPath: (path: string) => byPath.get(path) ?? null,
    },
  } as unknown as App;
}

const settings = {
  plusLicenseKey: "",
  miyoConnectionMode: "local",
  miyoServerUrl: "",
  copilotFolder: "copilot",
  copilotRootHistory: [],
} as unknown as CopilotSettings;

describe("searchNotesWithMiyo", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getSettings).mockReturnValue(settings);
    mockResolveBaseUrl.mockResolvedValue("http://127.0.0.1:8742");
  });

  describe("searchNotesWithMiyo()", () => {
    it("searches the current vault in Miyo and returns its notes in Miyo's relevance order", async () => {
      const stoicism = vaultFile("Reading/Stoicism.md");
      const journal = vaultFile("Journal/2026-11-30.md");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/Reading/Stoicism.md", 0.9),
          chunk("Vault/Journal/2026-11-30.md", 0.6),
        ],
      });

      const files = await searchNotesWithMiyo(
        vaultWith([journal, stoicism]),
        "how to stay calm",
        settings
      );

      expect(files).toEqual([stoicism, journal]);
      expect(mockSearch).toHaveBeenCalledWith(
        "http://127.0.0.1:8742",
        "Vault",
        "how to stay calm",
        MIYO_SEARCH_CANDIDATE_LIMIT
      );
    });

    it("asks Miyo for its full candidate pool so a note ranked below 100 chunks of Copilot's own folders is still found (https://github.com/Brevilabs/obsidian-copilot-private/issues/284)", async () => {
      const note = vaultFile("Note.md");
      const copilotChunks = Array.from({ length: 100 }, (_, i) =>
        chunk(`Vault/copilot/chats/chat-${i}.md`, 0.99 - i / 1000)
      );
      mockSearch.mockImplementation(
        (_baseUrl: string, _folder: string, _query: string, limit: number) => ({
          results: [...copilotChunks, chunk("Vault/Note.md", 0.5)].slice(0, limit),
        })
      );

      await expect(searchNotesWithMiyo(vaultWith([note]), "query", settings)).resolves.toEqual([
        note,
      ]);
    });

    it("lists a note once, at the rank of its best chunk, when Miyo returns several of its chunks (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
      const a = vaultFile("A.md");
      const b = vaultFile("B.md");
      mockSearch.mockResolvedValue({
        results: [chunk("Vault/A.md", 0.9), chunk("Vault/B.md", 0.8), chunk("Vault/A.md", 0.7)],
      });

      await expect(searchNotesWithMiyo(vaultWith([a, b]), "query", settings)).resolves.toEqual([
        a,
        b,
      ]);
    });

    it("skips notes no longer in the vault (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
      const kept = vaultFile("Kept.md");
      mockSearch.mockResolvedValue({
        results: [chunk("Vault/Deleted.md", 0.95), chunk("Vault/Kept.md", 0.5)],
      });

      await expect(searchNotesWithMiyo(vaultWith([kept]), "query", settings)).resolves.toEqual([
        kept,
      ]);
    });

    it("lists notes under the Copilot folder that Miyo returns, leaving the scope to Miyo's folder rules (https://github.com/Brevilabs/obsidian-copilot-private/issues/1090)", async () => {
      const contact = vaultFile("copilot/projects/Interviews/CRM/contact.md");
      const chat = vaultFile("copilot/copilot-conversations/chat.md");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/copilot/projects/Interviews/CRM/contact.md", 0.9),
          chunk("Vault/copilot/copilot-conversations/chat.md", 0.5),
        ],
      });

      await expect(
        searchNotesWithMiyo(vaultWith([contact, chat]), "query", settings)
      ).resolves.toEqual([contact, chat]);
    });

    it("returns the shared empty list when nothing Miyo found can be opened", async () => {
      mockSearch.mockResolvedValue({ results: [chunk("Vault/Deleted.md", 0.9)] });

      await expect(searchNotesWithMiyo(vaultWith([]), "query", settings)).resolves.toBe(
        EMPTY_MIYO_NOTE_MATCHES
      );
    });

    it("rejects when Miyo cannot be reached", async () => {
      mockResolveBaseUrl.mockRejectedValue(new Error("Miyo base URL not available"));

      await expect(searchNotesWithMiyo(vaultWith([]), "query", settings)).rejects.toThrow(
        "Miyo base URL not available"
      );
      expect(mockSearch).not.toHaveBeenCalled();
    });

    it("rejects instead of waiting forever when Miyo accepts the request but never answers (https://github.com/Brevilabs/obsidian-copilot-private/issues/280)", async () => {
      jest.useFakeTimers();
      try {
        mockSearch.mockReturnValue(new Promise(() => {}));

        const search = searchNotesWithMiyo(vaultWith([]), "query", settings);
        const rejection = expect(search).rejects.toThrow("Miyo note search");
        await jest.advanceTimersByTimeAsync(MIYO_NOTE_SEARCH_TIMEOUT_MS);

        await rejection;
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
