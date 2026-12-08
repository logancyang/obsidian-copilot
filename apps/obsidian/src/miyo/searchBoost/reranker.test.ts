import { logInfo } from "@/logger";
import { BOOST_MIYO_COUNT, type BoostCandidate } from "@/miyo/searchBoost/boostPool";
import { AiBooster, type RerankClient, rerankDocument } from "@/miyo/searchBoost/reranker";
import type { NoteMatch, SearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { setSettings } from "@/settings/model";
import { readdirSync, readFileSync } from "fs";
import { type App, TFile } from "obsidian";
import path from "path";

jest.mock("@/logger", () => ({ logInfo: jest.fn() }));

type Ranking = Awaited<ReturnType<RerankClient["rerank"]>>;

const NOW = new Date(2026, 11, 2, 14, 32);

function scored(...scores: [index: number, relevanceScore: number][]): Ranking {
  return {
    response: { data: scores.map(([index, relevance_score]) => ({ index, relevance_score })) },
  };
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
  { file: crm, miyoScore: 0.9, snippet: "Anna runs procurement" },
  { file: meeting, miyoScore: 0.5, snippet: "Discussed the renewal" },
  { file: nameOnly, miyoScore: null, snippet: null },
];

const noteTexts: Record<string, string> = {
  [crm.path]: "---\ntags: [crm]\n---\n# Kowalczyk CRM\n\nAnna runs procurement.",
  [meeting.path]: "Discussed the renewal with Anna.",
};
const cachedRead = jest.fn(async (file: TFile) => noteTexts[file.path] ?? "");

const app = {
  metadataCache: {
    getFileCache: (file: TFile) => (file === crm ? { frontmatter: { tags: ["crm"] } } : null),
  },
  vault: { cachedRead },
} as unknown as App;

const searchable: SearchableFiles = {
  files: [crm, meeting, nameOnly],
  matchFileNames: () => [{ item: nameOnly, matchesEveryWord: true }],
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

function boosterWith(rerank: jest.Mock) {
  return new AiBooster(app, searchable, { rerank }, () => NOW);
}

function sentDocuments(rerank: jest.Mock, call = 0): string[] {
  return rerank.mock.calls[call][1] as string[];
}

function contentLine(document: string): string | undefined {
  return document.split("\n").find((line) => line.startsWith("Content: "));
}

async function documentsSentFor(texts: Record<string, string>): Promise<string[]> {
  cachedRead.mockImplementation(async (file: TFile) => texts[file.path] ?? "");
  const rerank = jest.fn().mockResolvedValue(scored([0, 0.5]));
  await boosterWith(rerank).rerank("kowalczyk", rows);
  return sentDocuments(rerank);
}

describe("reranker", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    cachedRead.mockImplementation(async (file: TFile) => noteTexts[file.path] ?? "");
  });

  describe("rerankDocument()", () => {
    it("describes a Miyo match by name, folder, type, local dates with their distance from today, size, tags, Miyo's snippet, and the start of the note's text", () => {
      const candidate: BoostCandidate = {
        file: vaultFile("CRM/Kowalczyk CRM.md", {
          ctime: new Date(2026, 10, 29, 23, 50).getTime(),
          mtime: new Date(2026, 11, 1, 8, 0).getTime(),
          size: 840,
        }),
        miyoRank: 1,
        snippet: "Anna Kowalczyk runs procurement",
      };

      expect(
        rerankDocument(candidate, ["crm", "client"], NOW, "# Kowalczyk CRM Anna runs procurement.")
      ).toBe(
        [
          "File: Kowalczyk CRM.md",
          "Folder: CRM",
          "Type: md",
          "Created: 2026-11-29 23:50 (3 days ago)",
          "Modified: 2026-12-01 08:00 (yesterday)",
          "Size: 840 B",
          "Tags: crm, client",
          "Snippet: Anna Kowalczyk runs procurement",
          "Content: # Kowalczyk CRM Anna runs procurement.",
        ].join("\n")
      );
    });

    it("leaves out the folder, tags, snippet, and content lines when a file at the vault root has none (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
      const today = new Date(2026, 11, 2, 9, 5).getTime();
      const candidate: BoostCandidate = {
        file: vaultFile("Vendor agreement.PDF", { ctime: today, mtime: today, size: 2_100_000 }),
        miyoRank: null,
        snippet: null,
      };

      expect(rerankDocument(candidate, [], NOW, "")).toBe(
        [
          "File: Vendor agreement.PDF",
          "Type: pdf",
          "Created: 2026-12-02 09:05 (today)",
          "Modified: 2026-12-02 09:05 (today)",
          "Size: 2.0 MB",
        ].join("\n")
      );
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
        expect(filesWith("this.client.rerank(")).toEqual([path.join("searchBoost", "reranker.ts")]);
        expect(filesWith("new AiBooster(")).toEqual(["openMiyoNoteSearch.ts"]);
      });
    });

    describe("rerank()", () => {
      it("puts the candidates the reranker scored first, highest score first, each carrying its score, and keeps the other rows below in their order with no score (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const rerank = jest.fn().mockResolvedValue(scored([2, 0.71], [0, 0.32]));

        const reranked = await boosterWith(rerank).rerank("kowalczyk org chart", rows);

        expect(reranked).toEqual([
          { ...rows[2], aiScore: 0.71 },
          { ...rows[0], aiScore: 0.32 },
          rows[1],
        ]);
      });

      it("keeps the pool's order for candidates with equal scores", async () => {
        const rerank = jest.fn().mockResolvedValue(scored([2, 0.5], [1, 0.5], [0, 0.5]));

        const reranked = await boosterWith(rerank).rerank("kowalczyk", rows);

        expect(reranked).toEqual(rows.map((row) => ({ ...row, aiScore: 0.5 })));
      });

      it("sends the query and one document per Miyo note and file-name match, and no other file, in one request with each note's tags", async () => {
        const rerank = jest.fn().mockResolvedValue(scored([0, 0.5]));

        await boosterWith(rerank).rerank("the pdf i added today", rows);

        expect(rerank).toHaveBeenCalledTimes(1);
        expect(rerank.mock.calls[0][0]).toBe("the pdf i added today");
        const documents = sentDocuments(rerank);
        expect(documents.map((document) => document.split("\n")[0])).toEqual([
          "File: Kowalczyk CRM.md",
          "File: Meeting with Kowalczyk.md",
          "File: Kowalczyk org chart.canvas",
        ]);
        expect(documents[0]).toContain("Tags: crm");
      });

      it("keeps the Miyo snippet of a listed note that entered the pool as a file-name match below Miyo's top notes, while the reranker gets no snippet for it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const topMiyoRows: NoteMatch[] = Array.from({ length: BOOST_MIYO_COUNT }, (_, index) => ({
          file: vaultFile(`Notes/Note ${index}.md`),
          miyoScore: 0.9,
          snippet: "A closer match",
        }));
        const lisbon = vaultFile("Travel/Lisbon.md");
        const listedLisbon: NoteMatch = { file: lisbon, miyoScore: 0.01, snippet: "Lisbon trip" };
        const rerank = jest.fn().mockResolvedValue(scored([20, 0.8]));
        const booster = new AiBooster(
          app,
          {
            files: [...topMiyoRows.map(({ file }) => file), lisbon],
            matchFileNames: () => [{ item: lisbon, matchesEveryWord: true }],
          },
          { rerank },
          () => NOW
        );

        const reranked = await booster.rerank("lisbon", [...topMiyoRows, listedLisbon]);

        const lisbonDocument = sentDocuments(rerank)[20];
        expect(lisbonDocument).toMatch(/^File: Lisbon\.md\n/);
        expect(lisbonDocument).not.toContain("Snippet:");
        expect(reranked?.[0]).toEqual({ ...listedLisbon, aiScore: 0.8 });
      });

      it("sends the reranker nothing about a note Miyo returned from a folder Copilot search leaves out, and keeps it below the judged rows (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const savedChat = vaultFile("copilot/copilot-conversations/Salary chat.md");
        const rerank = jest.fn().mockResolvedValue(scored([0, 0.7]));
        const withSavedChat = [{ file: savedChat, miyoScore: 0.95, snippet: "salary" }, ...rows];

        const reranked = await boosterWith(rerank).rerank("kowalczyk salary", withSavedChat);

        expect(sentDocuments(rerank).join("\n")).not.toContain("Salary chat");
        expect(reranked?.map(({ file }) => file)).toEqual([crm, savedChat, meeting, nameOnly]);
      });

      it("keeps one reranker call in flight and starts only the newest of the queries that waited for it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const first = deferred<Ranking>();
        const firstStarted = deferred<void>();
        const rerank = jest
          .fn()
          .mockImplementationOnce(() => {
            firstStarted.resolve();
            return first.promise;
          })
          .mockResolvedValueOnce(scored([0, 0.5]));
        const booster = boosterWith(rerank);

        const older = booster.rerank("kow", rows);
        await firstStarted.promise;
        const superseded = booster.rerank("kowal", rows);
        const newest = booster.rerank("kowalczyk", rows);
        expect(rerank).toHaveBeenCalledTimes(1);
        first.resolve(scored([0, 0.5]));

        await expect(superseded).resolves.toBeNull();
        await expect(older).resolves.not.toBeNull();
        await expect(newest).resolves.not.toBeNull();
        expect(rerank).toHaveBeenCalledTimes(2);
        expect(rerank.mock.calls[1][0]).toBe("kowalczyk");
      });

      it("sends each Markdown note's text after its snippet, without the front matter and with every whitespace run collapsed to one space (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const documents = await documentsSentFor({
          [crm.path]:
            "---\ntags: [crm]\nowner: Anna\n---\n\n# Kowalczyk CRM\n\n  Anna\t runs\n\nprocurement.  \n",
          [meeting.path]: "Discussed   the renewal\nwith Anna.",
        });

        expect(documents[0].split("\n").slice(-2)).toEqual([
          "Snippet: Anna runs procurement",
          "Content: # Kowalczyk CRM Anna runs procurement.",
        ]);
        expect(contentLine(documents[1])).toBe("Content: Discussed the renewal with Anna.");
      });

      it("sends only the first 1,000 characters of a long note's text (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const opening = "Kowalczyk ".repeat(100);
        const documents = await documentsSentFor({ [crm.path]: `${opening}procurement terms` });

        expect(contentLine(documents[0])).toBe(`Content: ${opening.slice(0, 1_000)}`);
      });

      it("counts the 1,000 characters by character, so an emoji at the cap is sent whole rather than cut in half (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const documents = await documentsSentFor({ [crm.path]: `${"a".repeat(999)}🙂🙂 and more` });

        expect(contentLine(documents[0])).toBe(`Content: ${"a".repeat(999)}🙂`);
      });

      it("sends no content line for a file that is not a Markdown note, and never reads it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const documents = await documentsSentFor({ [nameOnly.path]: '{"nodes":[]}' });

        expect(contentLine(documents[2])).toBeUndefined();
        expect(cachedRead.mock.calls.map(([file]) => file)).toEqual([crm, meeting]);
      });

      it("sends no content line for a note with no text below its front matter (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const documents = await documentsSentFor({
          [crm.path]: "---\ntags: [crm]\n---\n \n\t\n",
          [meeting.path]: "",
        });

        expect(contentLine(documents[0])).toBeUndefined();
        expect(contentLine(documents[1])).toBeUndefined();
      });

      it("drops only the content line of a note that cannot be read and still sends every candidate (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        cachedRead.mockImplementation(async (file: TFile) => {
          if (file === crm) throw new Error("ENOENT");
          return "Discussed the renewal with Anna.";
        });
        const rerank = jest.fn().mockResolvedValue(scored([0, 0.5]));

        await boosterWith(rerank).rerank("kowalczyk", rows);

        const documents = sentDocuments(rerank);
        expect(documents).toHaveLength(3);
        expect(documents[0]).toMatch(/^File: Kowalczyk CRM\.md\n/);
        expect(contentLine(documents[0])).toBeUndefined();
        expect(contentLine(documents[1])).toBe("Content: Discussed the renewal with Anna.");
      });

      it("logs the query's length, pool size, and scores, but the query text only while debug is on, because the log goes into diagnostic reports (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const rerank = jest.fn().mockResolvedValue(scored([2, 0.71], [0, 0.32]));

        setSettings({ debug: false });
        await boosterWith(rerank).rerank("kowalczyk salary", rows);
        const quiet: unknown = (logInfo as jest.Mock).mock.calls.at(-1)?.[1];
        setSettings({ debug: true });
        await boosterWith(rerank).rerank("kowalczyk salary", rows);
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
          const rerank = jest
            .fn()
            .mockReturnValueOnce(new Promise<Ranking>(() => undefined))
            .mockResolvedValueOnce(scored([0, 0.5]));
          const booster = boosterWith(rerank);

          let answered = false;
          const hung = booster.rerank("kowalczyk", rows).finally(() => (answered = true));
          await jest.advanceTimersByTimeAsync(1_499);
          expect(answered).toBe(false);
          await jest.advanceTimersByTimeAsync(1);

          await expect(hung).resolves.toBeNull();
          await expect(booster.rerank("kowalczyk crm", rows)).resolves.not.toBeNull();
          expect(rerank).toHaveBeenCalledTimes(2);
        });

        it("counts reading the notes against the 1.5 s, so reads that finish after it give no ranking and never send the call, while a search started after them is sent (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
          const read = deferred<string>();
          cachedRead.mockReturnValue(read.promise);
          const rerank = jest.fn().mockResolvedValue(scored([0, 0.5]));

          const slow = boosterWith(rerank).rerank("kowalczyk", rows);
          await jest.advanceTimersByTimeAsync(1_500);
          await expect(slow).resolves.toBeNull();
          read.resolve("Discussed the renewal with Anna.");
          cachedRead.mockResolvedValue("Discussed the renewal with Anna.");

          await expect(boosterWith(rerank).rerank("kowalczyk crm", rows)).resolves.not.toBeNull();
          expect(rerank.mock.calls.map(([query]: [string]) => query)).toEqual(["kowalczyk crm"]);
        });

        it("counts the wait for an older query's call against the newer query's 1.5 s, so the dialog never waits longer for AI boost (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
          const older = deferred<Ranking>();
          const olderSent = deferred<void>();
          const rerank = jest
            .fn()
            .mockImplementationOnce(() => {
              olderSent.resolve();
              return older.promise;
            })
            .mockReturnValueOnce(new Promise<Ranking>(() => undefined));
          const booster = boosterWith(rerank);
          void booster.rerank("kow", rows);
          await olderSent.promise;

          let answered = false;
          const newer = booster.rerank("kowalczyk", rows).finally(() => (answered = true));
          await jest.advanceTimersByTimeAsync(1_000);
          older.resolve(scored([0, 0.5]));
          await jest.advanceTimersByTimeAsync(499);
          expect(rerank).toHaveBeenCalledTimes(2);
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
        const rerank = jest.fn().mockResolvedValue(scored([0, 0.5]));
        const booster = boosterWith(rerank);
        const reading = booster.rerank("kowalczyk", rows);
        await readStarted.promise;

        booster.cancel();
        read.resolve("Discussed the renewal with Anna.");

        await expect(reading).resolves.toBeNull();
        expect(rerank).not.toHaveBeenCalled();
      });

      it("sends nothing for a query still waiting for the call in flight once it is cancelled (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const first = deferred<Ranking>();
        const firstSent = deferred<void>();
        const rerank = jest.fn().mockImplementationOnce(() => {
          firstSent.resolve();
          return first.promise;
        });
        const booster = boosterWith(rerank);
        const running = booster.rerank("kow", rows);
        await firstSent.promise;
        const waiting = booster.rerank("kowalczyk", rows);

        booster.cancel();
        first.resolve(scored([0, 0.5]));

        await expect(waiting).resolves.toBeNull();
        await running;
        expect(rerank).toHaveBeenCalledTimes(1);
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
