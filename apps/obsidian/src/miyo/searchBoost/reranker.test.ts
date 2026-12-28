import { logInfo } from "@/logger";
import { BOOST_MIYO_COUNT, type BoostCandidate } from "@/miyo/searchBoost/boostPool";
import { AiBooster, relevanceQuestion, type RerankClient } from "@/miyo/searchBoost/reranker";
import type { NoteMatch, SearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { hasVerifiedFeature } from "@/plusUtils";
import { setSettings } from "@/settings/model";
import { readdirSync, readFileSync } from "fs";
import { DateTime } from "luxon";
import { type App, TFile } from "obsidian";
import path from "path";

jest.mock("@/plusUtils", () => ({ hasVerifiedFeature: jest.fn(() => true) }));
jest.mock("@/logger", () => ({ logInfo: jest.fn() }));

type Ranking = Awaited<ReturnType<RerankClient["broca"]>>;

const NOW = new Date(2026, 11, 2, 14, 32);

function scored(...scores: [index: number, noul: number][]): Ranking {
  return Object.fromEntries(scores.map(([index, noul]) => [index, { noul }]));
}

function vaultFile(filePath: string, stat = { ctime: 0, mtime: 0, size: 100 }): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(filePath);
  file.stat = stat;
  return file;
}

const crm = vaultFile("CRM/Kowalczyk CRM.md");
const meeting = vaultFile("Meetings/Meeting with Kowalczyk.md");
const nameOnly = vaultFile("Kowalczyk org chart.canvas");
const rows: NoteMatch[] = [
  { file: crm, miyoScore: 0.9, snippet: "Anna runs", passage: "Anna runs procurement" },
  { file: meeting, miyoScore: 0.5, snippet: "Discussed the renewal" },
  { file: nameOnly, miyoScore: null, snippet: null },
];

const noteTexts: Record<string, string> = {
  [crm.path]: "---\ntags: [crm]\n---\n# Kowalczyk CRM\n\nAnna runs procurement.",
  [meeting.path]: "Discussed the renewal with Anna.",
};
const cachedRead = jest.fn(async (file: TFile) => noteTexts[file.path] ?? "");

const loadBoost = jest.fn(() => true);
const app = {
  loadLocalStorage: loadBoost,
  metadataCache: {
    getFileCache: (file: TFile) => (file === crm ? { frontmatter: { tags: ["crm"] } } : null),
  },
  vault: { cachedRead },
} as unknown as App;

const searchable: SearchableFiles = {
  files: [crm, meeting, nameOnly],
  matchFileNames: () => [nameOnly],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function sourceFilesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sourceFilesUnder(path.join(dir, entry.name))
      : [path.join(dir, entry.name)]
  );
}

function boosterWith(broca: jest.Mock) {
  return new AiBooster(app, searchable, { broca }, () => NOW);
}

function sentFiles(broca: jest.Mock): Record<string, unknown>[] {
  const questions = broca.mock.calls[0][1] as Parameters<RerankClient["broca"]>[1];
  return Object.values(questions).map(({ instructions }) => instructions.file);
}

async function filesSentFor(texts: Record<string, string>): Promise<Record<string, unknown>[]> {
  cachedRead.mockImplementation(async (file: TFile) => texts[file.path] ?? "");
  const broca = jest.fn().mockResolvedValue(scored([0, 0.5]));
  await boosterWith(broca).rerank("kowalczyk", rows);
  return sentFiles(broca);
}

function appWithFrontMatter(frontmatter: Record<string, unknown>): App {
  return { metadataCache: { getFileCache: () => ({ frontmatter }) } } as unknown as App;
}

describe("reranker", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setSettings({ enableMiyo: true, miyoConnectionMode: "local" });
    cachedRead.mockImplementation(async (file: TFile) => noteTexts[file.path] ?? "");
  });

  describe("relevanceQuestion()", () => {
    const now = DateTime.fromJSDate(NOW);
    const transcript: BoostCandidate = {
      file: vaultFile("Sources/Pull framework.md", {
        ctime: new Date(2026, 10, 29, 23, 50).getTime(),
        mtime: new Date(2026, 11, 1, 8, 0).getTime(),
        size: 840,
      }),
      miyoRank: 1,
      passage: "Pull is a thing a person has.",
    };

    it("asks whether the searcher would be glad to open the file, describing it by name, folder, type, local dates with their distance from today, size, tags, properties, the part Miyo matched, and the start of the note's text", () => {
      const app = appWithFrontMatter({ author: "Lenny's Podcast", tags: ["reader"] });

      expect(relevanceQuestion(app, transcript, now, "The theory behind a sales call")).toEqual({
        type: "noul",
        instructions: {
          ask: "Would someone who typed this search be glad to open this file?",
          file: {
            name: "Pull framework.md",
            folder: "Sources",
            type: "md",
            created: "2026-11-29 23:50 (3 days ago)",
            modified: "2026-12-01 08:00 (yesterday)",
            size: "840 B",
            tags: ["reader"],
            properties: '{"author":"Lenny\'s Podcast"}',
            matching_part: "Pull is a thing a person has.",
            content: "The theory behind a sales call",
          },
        },
        criteria: {
          true: "The file is what the search asks for, or has real information about it, even when the search is short, misspelled or in another language",
          false:
            "The file only shares a word or a broad subject with the search, or has nothing to do with it",
        },
      });
    });

    it("leaves out the tags, properties, matching part, and content a file does not have", () => {
      const today = new Date(2026, 11, 2, 9, 5).getTime();
      const pdf: BoostCandidate = {
        file: vaultFile("Vendor agreement.PDF", { ctime: today, mtime: today, size: 2_100_000 }),
        miyoRank: null,
        passage: "",
      };

      expect(relevanceQuestion(appWithFrontMatter({}), pdf, now, "").instructions.file).toEqual({
        name: "Vendor agreement.PDF",
        folder: "",
        type: "pdf",
        created: "2026-12-02 09:05 (today)",
        modified: "2026-12-02 09:05 (today)",
        size: "2.0 MB",
      });
    });

    it("sends at most the first 500 characters of a note's properties, so long ones cannot push the request over Jev's limit (https://github.com/Brevilabs/obsidian-copilot-private/issues/1147)", () => {
      const app = appWithFrontMatter({ author: "Lenny's Podcast", summary: "长".repeat(2_000) });

      const properties = relevanceQuestion(app, transcript, now, "").instructions.file.properties;

      expect(properties).toHaveLength(500);
      expect(properties).toMatch(/^\{"author":"Lenny's Podcast","summary":"长/);
    });

    it("sends at most the first 1,000 characters of the part Miyo matched, with every whitespace run collapsed to one space (https://github.com/Brevilabs/obsidian-copilot-private/issues/1147)", () => {
      const passage = `Pull\n\n  framework ${"a".repeat(2_000)}`;

      const part = relevanceQuestion(appWithFrontMatter({}), { ...transcript, passage }, now, "")
        .instructions.file.matching_part;

      expect(part).toBe(`Pull framework ${"a".repeat(985)}`);
    });
  });

  describe("AiBooster", () => {
    describe("constructor()", () => {
      it("is the search dialog's only caller of the reranker, constructed in exactly one place, with the Brevilabs client passed in (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const miyoDir = path.resolve(__dirname, "..");
        const sources = sourceFilesUnder(miyoDir)
          .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
          .map((file) => ({
            file: path.relative(miyoDir, file),
            source: readFileSync(file, "utf8"),
          }));
        const filesWith = (text: string) =>
          sources.flatMap(({ file, source }) =>
            Array<string>(source.split(text).length - 1).fill(file)
          );

        expect(filesWith("@/LLMProviders/brevilabsClient")).toEqual([]);
        expect(filesWith("this.client.broca(")).toEqual([path.join("searchBoost", "reranker.ts")]);
        expect(filesWith("new AiBooster(")).toEqual(["openCopilotSearch.ts"]);
      });
    });

    describe("rerank()", () => {
      it("lists only the candidates the reranker scored, highest score first, each carrying its score, and drops the rows it did not score (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const broca = jest.fn().mockResolvedValue(scored([2, 0.71], [0, 0.32]));

        const reranked = await boosterWith(broca).rerank("kowalczyk org chart", rows);

        expect(reranked).toEqual([
          { ...rows[2], aiScore: 0.71 },
          { ...rows[0], aiScore: 0.32 },
        ]);
      });

      it("sends no query or note text if Plus expires while the dialog is open (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const broca = jest.fn().mockResolvedValue(scored([0, 0.8]));
        const booster = boosterWith(broca);
        jest.mocked(hasVerifiedFeature).mockReturnValueOnce(false);

        await expect(booster.rerank("kowalczyk", rows)).resolves.toBeNull();
        expect(broca).not.toHaveBeenCalled();
      });

      it("does not send a request if consent is withdrawn while reading files (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const broca = jest.fn();
        cachedRead.mockImplementationOnce(async () => {
          loadBoost.mockReturnValueOnce(false);
          return "private";
        });
        await expect(boosterWith(broca).rerank("kowalczyk", rows)).resolves.toBeNull();
        expect(broca).not.toHaveBeenCalled();
      });
      it("keeps the pool's order for candidates with equal scores", async () => {
        const broca = jest.fn().mockResolvedValue(scored([2, 0.5], [1, 0.5], [0, 0.5]));

        const reranked = await boosterWith(broca).rerank("kowalczyk", rows);

        expect(reranked).toEqual(rows.map((row) => ({ ...row, aiScore: 0.5 })));
      });

      it("asks one question per Miyo note and file-name match, and no other file, in one request with the search, the local time, and each note's tags", async () => {
        const broca = jest.fn().mockResolvedValue(scored([0, 0.5]));

        await boosterWith(broca).rerank("the pdf i added today", rows);

        expect(broca).toHaveBeenCalledTimes(1);
        expect(broca.mock.calls[0][0]).toEqual({
          query: "the pdf i added today",
          now: "2026-12-02 Wednesday 14:32",
        });
        const files = sentFiles(broca);
        expect(files.map(({ name }) => name)).toEqual([
          "Kowalczyk CRM.md",
          "Meeting with Kowalczyk.md",
          "Kowalczyk org chart.canvas",
        ]);
        expect(files[0].tags).toEqual(["crm"]);
      });

      it("keeps the Miyo snippet of a listed note that entered the pool as a file-name match below Miyo's top notes, while the reranker gets no matching part for it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const topMiyoRows: NoteMatch[] = Array.from({ length: BOOST_MIYO_COUNT }, (_, index) => ({
          file: vaultFile(`Notes/Note ${index}.md`),
          miyoScore: 0.9,
          snippet: "A closer match",
        }));
        const lisbon = vaultFile("Travel/Lisbon.md");
        const listedLisbon: NoteMatch = {
          file: lisbon,
          miyoScore: 0.01,
          snippet: "Lisbon trip",
          passage: "Lisbon trip in May",
        };
        const broca = jest.fn().mockResolvedValue(scored([20, 0.8]));
        const booster = new AiBooster(
          app,
          {
            files: [...topMiyoRows.map(({ file }) => file), lisbon],
            matchFileNames: () => [lisbon],
          },
          { broca },
          () => NOW
        );

        const reranked = await booster.rerank("lisbon", [...topMiyoRows, listedLisbon]);

        const lisbonFile = sentFiles(broca)[20];
        expect(lisbonFile.name).toBe("Lisbon.md");
        expect(lisbonFile).not.toHaveProperty("matching_part");
        expect(reranked?.[0]).toEqual({ ...listedLisbon, aiScore: 0.8 });
      });

      it("sends the reranker nothing about a note Miyo returned from a folder Copilot search leaves out, and leaves it out of the ranked list (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const savedChat = vaultFile("copilot/copilot-conversations/Salary chat.md");
        const broca = jest.fn().mockResolvedValue(scored([0, 0.7]));
        const withSavedChat = [{ file: savedChat, miyoScore: 0.95, snippet: "salary" }, ...rows];

        const reranked = await boosterWith(broca).rerank("kowalczyk salary", withSavedChat);

        expect(JSON.stringify(sentFiles(broca))).not.toContain("Salary chat");
        expect(reranked?.map(({ file }) => file)).toEqual([crm]);
      });

      it("keeps one reranker call in flight and starts only the newest of the queries that waited for it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const first = deferred<Ranking>();
        const firstStarted = deferred<void>();
        const broca = jest
          .fn()
          .mockImplementationOnce(() => {
            firstStarted.resolve();
            return first.promise;
          })
          .mockResolvedValueOnce(scored([0, 0.5]));
        const booster = boosterWith(broca);

        const older = booster.rerank("kow", rows);
        await firstStarted.promise;
        const superseded = booster.rerank("kowal", rows);
        const newest = booster.rerank("kowalczyk", rows);
        expect(broca).toHaveBeenCalledTimes(1);
        first.resolve(scored([0, 0.5]));

        await expect(superseded).resolves.toBeNull();
        await expect(older).resolves.not.toBeNull();
        await expect(newest).resolves.not.toBeNull();
        expect(broca).toHaveBeenCalledTimes(2);
        expect(broca.mock.calls[1][0]).toMatchObject({ query: "kowalczyk" });
      });

      it("sends each Markdown note's text with the part Miyo matched, without the front matter and with every whitespace run collapsed to one space (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const files = await filesSentFor({
          [crm.path]:
            "---\ntags: [crm]\nowner: Anna\n---\n\n# Kowalczyk CRM\n\n  Anna\t runs\n\nprocurement.  \n",
          [meeting.path]: "Discussed   the renewal\nwith Anna.",
        });

        expect(files[0]).toMatchObject({
          matching_part: "Anna runs procurement",
          content: "# Kowalczyk CRM Anna runs procurement.",
        });
        expect(files[1].content).toBe("Discussed the renewal with Anna.");
      });

      it("sends only the first 1,000 characters of a long note's text (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const opening = "Kowalczyk ".repeat(100);
        const files = await filesSentFor({ [crm.path]: `${opening}procurement terms` });

        expect(files[0].content).toBe(opening.slice(0, 1_000));
      });

      it("counts the 1,000 characters by character, so an emoji at the cap is sent whole rather than cut in half (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const files = await filesSentFor({ [crm.path]: `${"a".repeat(999)}🙂🙂 and more` });

        expect(files[0].content).toBe(`${"a".repeat(999)}🙂`);
      });

      it("sends no content for a file that is not a Markdown note, and never reads it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const files = await filesSentFor({ [nameOnly.path]: '{"nodes":[]}' });

        expect(files[2]).not.toHaveProperty("content");
        expect(cachedRead.mock.calls.map(([file]) => file)).toEqual([crm, meeting]);
      });

      it("sends no content for a note with no text below its front matter (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const files = await filesSentFor({
          [crm.path]: "---\ntags: [crm]\n---\n \n\t\n",
          [meeting.path]: "",
        });

        expect(files[0]).not.toHaveProperty("content");
        expect(files[1]).not.toHaveProperty("content");
      });

      it("drops only the content of a note that cannot be read and still sends every candidate (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        cachedRead.mockImplementation(async (file: TFile) => {
          if (file === crm) throw new Error("ENOENT");
          return "Discussed the renewal with Anna.";
        });
        const broca = jest.fn().mockResolvedValue(scored([0, 0.5]));

        await boosterWith(broca).rerank("kowalczyk", rows);

        const files = sentFiles(broca);
        expect(files).toHaveLength(3);
        expect(files[0].name).toBe("Kowalczyk CRM.md");
        expect(files[0]).not.toHaveProperty("content");
        expect(files[1].content).toBe("Discussed the renewal with Anna.");
      });

      it("logs the query's length, pool size, and scores, but the query text only while debug is on, because the log goes into diagnostic reports (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const broca = jest.fn().mockResolvedValue(scored([2, 0.71], [0, 0.32]));

        setSettings({ debug: false });
        await boosterWith(broca).rerank("kowalczyk salary", rows);
        const quiet: unknown = (logInfo as jest.Mock).mock.calls.at(-1)?.[1];
        setSettings({ debug: true });
        await boosterWith(broca).rerank("kowalczyk salary", rows);
        const debug: unknown = (logInfo as jest.Mock).mock.calls.at(-1)?.[1];
        setSettings({ debug: false });

        expect(quiet).toMatchObject({ queryLength: 16, poolSize: 3, scores: [0.71, 0.32] });
        expect(JSON.stringify(quiet)).not.toContain("kowalczyk");
        expect(debug).toMatchObject({ query: "kowalczyk salary" });
      });

      it.each([
        ["an HTTP error", new Error("HTTP error: 429")],
        ["a network failure", new Error("offline")],
        ["a response with no scores", scored()],
      ])(
        "gives no ranking after %s, so the list stays as it was (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)",
        async (_, failure) => {
          const booster = boosterWith(
            failure instanceof Error
              ? jest.fn().mockRejectedValue(failure)
              : jest.fn().mockResolvedValue(failure)
          );

          await expect(booster.rerank("kowalczyk", rows)).resolves.toBeNull();
        }
      );

      describe("with fake timers", () => {
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it("gives no ranking once the reranker takes 1.5 s, so the dialog shows Miyo's order, and lets the next query call it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
          const broca = jest
            .fn()
            .mockReturnValueOnce(new Promise<Ranking>(() => undefined))
            .mockResolvedValueOnce(scored([0, 0.5]));
          const booster = boosterWith(broca);

          let answered = false;
          const hung = booster.rerank("kowalczyk", rows).finally(() => (answered = true));
          await jest.advanceTimersByTimeAsync(1_499);
          expect(answered).toBe(false);
          await jest.advanceTimersByTimeAsync(1);

          await expect(hung).resolves.toBeNull();
          await expect(booster.rerank("kowalczyk crm", rows)).resolves.not.toBeNull();
          expect(broca).toHaveBeenCalledTimes(2);
        });

        it("counts reading the notes against the 1.5 s, so reads that finish after it give no ranking and never send the call, while a search started after them is sent (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
          const read = deferred<string>();
          cachedRead.mockReturnValue(read.promise);
          const broca = jest.fn().mockResolvedValue(scored([0, 0.5]));

          const slow = boosterWith(broca).rerank("kowalczyk", rows);
          await jest.advanceTimersByTimeAsync(1_500);
          await expect(slow).resolves.toBeNull();
          read.resolve("Discussed the renewal with Anna.");
          cachedRead.mockResolvedValue("Discussed the renewal with Anna.");

          await expect(boosterWith(broca).rerank("kowalczyk crm", rows)).resolves.not.toBeNull();
          expect(
            broca.mock.calls.map(([state]: Parameters<RerankClient["broca"]>) => state.query)
          ).toEqual(["kowalczyk crm"]);
        });

        it("counts the wait for an older query's call against the newer query's 1.5 s, so the dialog never waits longer for AI boost (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
          const older = deferred<Ranking>();
          const olderSent = deferred<void>();
          const broca = jest
            .fn()
            .mockImplementationOnce(() => {
              olderSent.resolve();
              return older.promise;
            })
            .mockReturnValueOnce(new Promise<Ranking>(() => undefined));
          const booster = boosterWith(broca);
          void booster.rerank("kow", rows);
          await olderSent.promise;

          let answered = false;
          const newer = booster.rerank("kowalczyk", rows).finally(() => (answered = true));
          await jest.advanceTimersByTimeAsync(1_000);
          older.resolve(scored([0, 0.5]));
          await jest.advanceTimersByTimeAsync(499);
          expect(broca).toHaveBeenCalledTimes(2);
          expect(answered).toBe(false);
          await jest.advanceTimersByTimeAsync(1);

          expect(answered).toBe(true);
          await expect(newer).resolves.toBeNull();
        });
      });
    });

    describe("cancel()", () => {
      it("sends nothing for a query cancelled while its notes are being read (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const read = deferred<string>();
        const readStarted = deferred<void>();
        cachedRead.mockImplementation(() => {
          readStarted.resolve();
          return read.promise;
        });
        const broca = jest.fn().mockResolvedValue(scored([0, 0.5]));
        const booster = boosterWith(broca);
        const reading = booster.rerank("kowalczyk", rows);
        await readStarted.promise;

        booster.cancel();
        read.resolve("Discussed the renewal with Anna.");

        await expect(reading).resolves.toBeNull();
        expect(broca).not.toHaveBeenCalled();
      });

      it("sends nothing for a query still waiting for the call in flight once it is cancelled (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const first = deferred<Ranking>();
        const firstSent = deferred<void>();
        const broca = jest.fn().mockImplementationOnce(() => {
          firstSent.resolve();
          return first.promise;
        });
        const booster = boosterWith(broca);
        const running = booster.rerank("kow", rows);
        await firstSent.promise;
        const waiting = booster.rerank("kowalczyk", rows);

        booster.cancel();
        first.resolve(scored([0, 0.5]));

        await expect(waiting).resolves.toBeNull();
        await running;
        expect(broca).toHaveBeenCalledTimes(1);
      });
    });

    describe("logOpened()", () => {
      it("logs the opened file's Miyo rank and AI boost rank", async () => {
        const booster = boosterWith(jest.fn().mockResolvedValue(scored([0, 0.32], [2, 0.71])));
        await booster.rerank("kowalczyk", rows);

        booster.logOpened(crm);

        expect(logInfo).toHaveBeenLastCalledWith("[Copilot search] Opened a result", {
          miyoRank: 1,
          aiRank: 2,
        });
      });
    });
  });
});
