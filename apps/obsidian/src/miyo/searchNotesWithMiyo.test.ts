import type { MiyoSearchResult } from "@/miyo/MiyoClient";
import * as fileNameMatcher from "@/miyo/fileNameMatcher";
import { MIYO_SEARCH_CANDIDATE_LIMIT } from "@/miyo/searchWithoutMissingFolders";
import {
  createCopilotSearch,
  createLocalSearch,
  EMPTY_MIYO_NOTE_MATCHES,
  FILE_NAME_MATCH_LIMIT,
  indexSearchableFiles,
  MIYO_NOTE_SEARCH_TIMEOUT_MS,
  type NoteMatch,
  RECENTLY_EDITED_FILE_LIMIT,
  recentlyEditedFiles,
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

function chunk(path: string, score: number, snippet?: string): MiyoSearchResult {
  return { id: `${path}#${score}`, path, score, snippet };
}

function filesOf(matches: readonly NoteMatch[]): TFile[] {
  return matches.map(({ file }) => file);
}

function vaultWith(files: TFile[], userIgnoredPaths: string[] = []): App {
  const byPath = new Map(files.map((file) => [file.path, file]));
  return {
    vault: {
      getName: () => "Vault",
      getAbstractFileByPath: (path: string) => byPath.get(path) ?? null,
      getFiles: jest.fn(() => files),
    },
    metadataCache: {
      isUserIgnored: (path: string) => userIgnoredPaths.includes(path),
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

  describe("createLocalSearch()", () => {
    it("finds keyword matches in note bodies and fuzzy filenames without consulting Miyo or reading excluded notes (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
      const body = vaultFile("Planning.md"),
        name = vaultFile("Launch.md"),
        hidden = vaultFile("Secret.md");
      const app = vaultWith([name, body, hidden], [hidden.path]);
      app.vault.cachedRead = jest.fn(async () => "Ready for LAUNCH");
      const search = createLocalSearch(app, { files: [name, body], matchFileNames: () => [name] });
      expect(filesOf(await search("launch", new AbortController().signal))).toEqual([name, body]);
      expect(app.vault.cachedRead).not.toHaveBeenCalledWith(hidden);
      expect(mockResolveBaseUrl).not.toHaveBeenCalled();
    });
    it("skips file reads for a cancelled search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
      const file = vaultFile("A.md"),
        app = vaultWith([file]);
      app.vault.cachedRead = jest.fn();
      const abort = new AbortController();
      abort.abort();
      expect(
        await createLocalSearch(app, { files: [file], matchFileNames: () => [] })(
          "launch",
          abort.signal
        )
      ).toHaveLength(0);
      expect(app.vault.cachedRead).not.toHaveBeenCalled();
    });
  });
  describe("createCopilotSearch()", () => {
    it("lists a file whose name fuzzy-matches the query even when Miyo does not return it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1151)", async () => {
      const transcript = vaultFile("Interviews/Transcript 2026-11-30.md");
      const crm = vaultFile("CRM/Kowalczyk CRM.md");
      mockSearch.mockResolvedValue({
        results: [chunk("Vault/Interviews/Transcript 2026-11-30.md", 0.9)],
      });

      const search = createCopilotSearch(vaultWith([transcript, crm]));

      expect(filesOf(await search("kowalcyk crm"))).toEqual([transcript, crm]);
    });

    it("keeps scripts and configuration files out of results even when Miyo ranks them first (https://github.com/Brevilabs/obsidian-copilot-private/issues/1156)", async () => {
      const script = vaultFile("Tools/Import.gs");
      const config = vaultFile("Data/Settings.JSON");
      const book = vaultFile("Books/Handbook.epub");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/Tools/Import.gs", 0.9),
          chunk("Vault/Data/Settings.JSON", 0.8),
          chunk("Vault/Books/Handbook.epub", 0.7),
        ],
      });

      const search = createCopilotSearch(vaultWith([script, config, book]));

      expect(filesOf(await search("onboarding"))).toEqual([book]);
    });

    it("puts a note matched by file name and also found by Miyo above Miyo's top note (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", async () => {
      const transcript = vaultFile("Interviews/Transcript.md");
      const crm = vaultFile("CRM/Kowalczyk.md");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/Interviews/Transcript.md", 0.9),
          chunk("Vault/CRM/Kowalczyk.md", 0.4),
        ],
      });

      const search = createCopilotSearch(vaultWith([transcript, crm]));

      expect(filesOf(await search("kowalcyk"))).toEqual([crm, transcript]);
    });

    it("keeps Miyo's score and snippet on notes Miyo found and leaves both empty on notes matched only by file name (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
      const transcript = vaultFile("Interviews/Transcript.md");
      const crm = vaultFile("CRM/Kowalczyk.md");
      mockSearch.mockResolvedValue({
        results: [chunk("Vault/Interviews/Transcript.md", 0.9, "…met Kowalczyk about the CRM")],
      });

      const search = createCopilotSearch(vaultWith([transcript, crm]));

      await expect(search("kowalcyk")).resolves.toEqual([
        {
          file: transcript,
          miyoScore: 0.9,
          snippet: "…met Kowalczyk about the CRM",
          passage: "…met Kowalczyk about the CRM",
        },
        { file: crm, miyoScore: null, snippet: null },
      ]);
    });

    it("returns Miyo's notes in Miyo's order when no file name matches", async () => {
      const stoicism = vaultFile("Reading/Stoicism.md");
      const journal = vaultFile("Journal/2026-11-30.md");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/Journal/2026-11-30.md", 0.9),
          chunk("Vault/Reading/Stoicism.md", 0.6),
        ],
      });

      const search = createCopilotSearch(vaultWith([stoicism, journal]));

      expect(filesOf(await search("how to stay calm"))).toEqual([journal, stoicism]);
    });

    it("returns the shared empty list when neither Miyo nor any file name matches", async () => {
      mockSearch.mockResolvedValue({ results: [] });

      const search = createCopilotSearch(vaultWith([vaultFile("Journal.md")]));

      await expect(search("kowalczyk")).resolves.toBe(EMPTY_MIYO_NOTE_MATCHES);
    });

    it("rejects when Miyo cannot be reached, so the dialog keeps explaining that Miyo is unavailable", async () => {
      mockResolveBaseUrl.mockRejectedValue(new Error("Miyo base URL not available"));

      const search = createCopilotSearch(vaultWith([vaultFile("CRM/Kowalczyk.md")]));

      await expect(search("kowalczyk")).rejects.toThrow("Miyo base URL not available");
    });

    it("leaves out file-name matches in Copilot's own folders, which Miyo does not index either (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", async () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      const savedChat = vaultFile("copilot/copilot-conversations/Kowalczyk follow-up.md");
      mockSearch.mockResolvedValue({ results: [] });

      const search = createCopilotSearch(vaultWith([crm, savedChat]));

      await expect(search("kowalcyk")).resolves.toEqual([
        { file: crm, miyoScore: null, snippet: null },
      ]);
    });

    it("leaves Copilot's own log file out of both file-name matches and Miyo's results, though Miyo indexes it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", async () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      const log = vaultFile("copilot/copilot-log.md");
      mockSearch.mockResolvedValue({
        results: [chunk("Vault/copilot/copilot-log.md", 0.9), chunk("Vault/CRM/Kowalczyk.md", 0.5)],
      });

      const search = createCopilotSearch(vaultWith([crm, log]));

      await expect(search("copilot log")).resolves.toEqual([
        { file: crm, miyoScore: 0.5, snippet: null, passage: "" },
      ]);
    });

    it("leaves files hidden by Obsidian's Excluded files, regex entries included, out of both file-name matches and Miyo's results (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", async () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      const diary = vaultFile("Journal/Kowalczyk secret diary.md");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/Journal/Kowalczyk secret diary.md", 0.9),
          chunk("Vault/CRM/Kowalczyk.md", 0.5),
        ],
      });

      const search = createCopilotSearch(vaultWith([crm, diary], [diary.path]));

      await expect(search("kowalcyk")).resolves.toEqual([
        { file: crm, miyoScore: 0.5, snippet: null, passage: "" },
      ]);
    });

    it("leaves out a file-name match deleted after the dialog opened (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", async () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      const deleted = vaultFile("Meeting with Kowalczyk.md");
      mockSearch.mockResolvedValue({ results: [] });
      const app = vaultWith([crm, deleted]);

      const search = createCopilotSearch(app);
      jest
        .spyOn(app.vault, "getAbstractFileByPath")
        .mockImplementation((path) => (path === deleted.path ? null : crm));

      await expect(search("kowalcyk")).resolves.toEqual([
        { file: crm, miyoScore: null, snippet: null },
      ]);
    });

    it("reads the vault's file list once per dialog instead of on every keystroke (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", async () => {
      mockSearch.mockResolvedValue({ results: [] });
      const app = vaultWith([vaultFile("CRM/Kowalczyk.md")]);

      const search = createCopilotSearch(app);
      await search("kow");
      await search("kowalczyk");

      expect(app.vault.getFiles).toHaveBeenCalledTimes(1);
    });

    it("matches file names in the index it is given, so the dialog and AI boost share one index (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      mockSearch.mockResolvedValue({ results: [] });
      const app = vaultWith([crm]);
      const files = indexSearchableFiles(app);

      const search = createCopilotSearch(app, files);

      expect(filesOf(await search("kowalcyk"))).toEqual([crm]);
      expect(app.vault.getFiles).toHaveBeenCalledTimes(1);
    });
  });

  describe("indexSearchableFiles()", () => {
    it("lists the vault's files except those in Copilot's own folders (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      const savedChat = vaultFile("copilot/copilot-conversations/Kowalczyk follow-up.md");

      expect(indexSearchableFiles(vaultWith([crm, savedChat])).files).toEqual([crm]);
    });

    it("keeps notes, documents and media in recent files and name matches while excluding configuration and scripts (https://github.com/Brevilabs/obsidian-copilot-private/issues/1156)", () => {
      const supported = ["md", "canvas", "base", "PDF", "txt", "docx", "png", "mp3", "mp4"].map(
        (extension) => vaultFile(`Launch.${extension}`)
      );
      const other = ["json", "gs", "JS", "yaml", "py", "zip"].map((extension) =>
        vaultFile(`Launch.${extension}`)
      );

      const files = indexSearchableFiles(vaultWith([...other, ...supported]));

      expect(files.files).toEqual(supported);
      expect(files.matchFileNames("launch")).toEqual(supported);
    });

    it("lists no file Obsidian's Excluded files setting hides, so AI boost never sends its name (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const crm = vaultFile("CRM/Kowalczyk.md");
      const archived = vaultFile("Archive/Kowalczyk 2019.md");

      const files = indexSearchableFiles(vaultWith([crm, archived], [archived.path]));

      expect(files.files).toEqual([crm]);
      expect(files.matchFileNames("kowalczyk")).toEqual([crm]);
    });

    it("returns the vault's files whose names fuzzy-match the query, closest match first (https://github.com/Brevilabs/obsidian-copilot-private/issues/1151)", () => {
      const crm = vaultFile("CRM/008 mrbrannigan@example.com.md");
      const planning = vaultFile("Notes/Brand planning again.md");
      const recipe = vaultFile("Recipes/Banana bread.md");

      const files = indexSearchableFiles(vaultWith([planning, recipe, crm]));

      expect(files.matchFileNames("brannigan")).toEqual([crm, planning]);
    });

    it(`keeps only the ${FILE_NAME_MATCH_LIMIT} best file-name matches when a word appears in more names, so the list stays responsive (https://github.com/Brevilabs/obsidian-copilot-private/issues/1124)`, () => {
      const pasted = Array.from({ length: FILE_NAME_MATCH_LIMIT + 20 }, (_, i) =>
        vaultFile(`Attachments/Pasted image ${i}.png`)
      );
      const litho = vaultFile("Research/Image on litho machine.md");

      const matches = indexSearchableFiles(vaultWith([...pasted, litho])).matchFileNames("image");

      expect(matches).toHaveLength(FILE_NAME_MATCH_LIMIT);
    });

    it("matches a query once when the dialog and AI boost both ask for its file names (https://github.com/Brevilabs/obsidian-copilot-private/issues/1124)", () => {
      const crm = vaultFile("CRM/Kowalczyk CRM.md");
      const match = jest.spyOn(fileNameMatcher, "rankFileNames");
      const files = indexSearchableFiles(vaultWith([crm]));

      const forDialog = files.matchFileNames("kowalczyk");
      const forBoost = files.matchFileNames("kowalczyk");
      files.matchFileNames("crm");

      expect(forBoost).toEqual(forDialog);
      expect(match.mock.calls.map(([, query]) => query)).toEqual(["kowalczyk", "crm"]);
      match.mockRestore();
    });
  });

  describe("recentlyEditedFiles()", () => {
    function editedAt(path: string, mtime: number): TFile {
      return Object.assign(vaultFile(path), { stat: { ctime: 0, mtime, size: 1 } });
    }

    it("lists the given files newest edit first, with no Miyo score or snippet (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", () => {
      const garden = editedAt("Projects/Garden plan.md", 100);
      const crm = editedAt("CRM/Kowalczyk CRM.md", 300);
      const invoices = editedAt("Docs/Q3 invoices.pdf", 200);

      expect(recentlyEditedFiles([garden, crm, invoices])).toEqual([
        { file: crm, miyoScore: null, snippet: null },
        { file: invoices, miyoScore: null, snippet: null },
        { file: garden, miyoScore: null, snippet: null },
      ]);
    });

    it(`keeps only the ${RECENTLY_EDITED_FILE_LIMIT} most recently edited files`, () => {
      const files = Array.from({ length: RECENTLY_EDITED_FILE_LIMIT + 5 }, (_, i) =>
        editedAt(`Journal/Day ${i}.md`, i)
      );

      const recent = filesOf(recentlyEditedFiles(files));

      expect(recent).toHaveLength(RECENTLY_EDITED_FILE_LIMIT);
      expect(recent[0]).toBe(files[files.length - 1]);
      expect(recent).not.toContain(files[4]);
    });

    it("returns the shared empty list for a vault with no files", () => {
      expect(recentlyEditedFiles([])).toBe(EMPTY_MIYO_NOTE_MATCHES);
    });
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

      const matches = await searchNotesWithMiyo(
        vaultWith([journal, stoicism]),
        "how to stay calm",
        settings
      );

      expect(filesOf(matches)).toEqual([stoicism, journal]);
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

      expect(filesOf(await searchNotesWithMiyo(vaultWith([note]), "query", settings))).toEqual([
        note,
      ]);
    });

    it("lists a note once, at the rank and with the score and snippet of its best chunk, when Miyo returns several of its chunks (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
      const a = vaultFile("A.md");
      const b = vaultFile("B.md");
      mockSearch.mockResolvedValue({
        results: [
          chunk("Vault/A.md", 0.9, "best part of A"),
          chunk("Vault/B.md", 0.8, "best part of B"),
          chunk("Vault/A.md", 0.7, "weaker part of A"),
        ],
      });

      await expect(searchNotesWithMiyo(vaultWith([a, b]), "query", settings)).resolves.toEqual([
        { file: a, miyoScore: 0.9, snippet: "best part of A", passage: "best part of A" },
        { file: b, miyoScore: 0.8, snippet: "best part of B", passage: "best part of B" },
      ]);
    });

    it("carries the best chunk's text without Miyo's title header, so AI boost can judge the part that matched (https://github.com/Brevilabs/obsidian-copilot-private/issues/1147)", async () => {
      const note = vaultFile("Note.md");
      mockSearch.mockResolvedValue({
        results: [
          {
            ...chunk("Vault/Note.md", 0.9),
            chunk_text: "\n\nNOTE TITLE: [[Note]]\n\nNOTE BLOCK CONTENT:\n\nThe best part.\n",
          },
          { ...chunk("Vault/Note.md", 0.4), chunk_text: "A weaker part." },
        ],
      });

      const [match] = await searchNotesWithMiyo(vaultWith([note]), "best part", settings);

      expect(match.passage).toBe("The best part.");
    });

    it.each([
      ["no chunk text", null],
      ["only its title header", "NOTE TITLE: [[Report]]\n\nNOTE BLOCK CONTENT:\n\n"],
    ])(
      "carries the snippet as the matching part when Miyo returns a chunk with %s, so AI boost does not judge a PDF on its name alone (https://github.com/Brevilabs/obsidian-copilot-private/issues/1147)",
      async (_case, chunkText) => {
        const report = vaultFile("Report.pdf");
        mockSearch.mockResolvedValue({
          results: [{ ...chunk("Vault/Report.pdf", 0.9, "…renewal terms"), chunk_text: chunkText }],
        });

        const [match] = await searchNotesWithMiyo(vaultWith([report]), "renewal", settings);

        expect(match.passage).toBe("…renewal terms");
      }
    );

    it("leaves the snippet empty when Miyo returns a chunk without one", async () => {
      const note = vaultFile("Note.md");
      mockSearch.mockResolvedValue({ results: [chunk("Vault/Note.md", 0.5)] });

      await expect(searchNotesWithMiyo(vaultWith([note]), "query", settings)).resolves.toEqual([
        { file: note, miyoScore: 0.5, snippet: null, passage: "" },
      ]);
    });

    it("skips notes no longer in the vault (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
      const kept = vaultFile("Kept.md");
      mockSearch.mockResolvedValue({
        results: [chunk("Vault/Deleted.md", 0.95), chunk("Vault/Kept.md", 0.5)],
      });

      expect(filesOf(await searchNotesWithMiyo(vaultWith([kept]), "query", settings))).toEqual([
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

      expect(
        filesOf(await searchNotesWithMiyo(vaultWith([contact, chat]), "query", settings))
      ).toEqual([contact, chat]);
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
