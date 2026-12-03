import { BrevilabsApiError } from "@/LLMProviders/brevilabsClient";
import { logInfo } from "@/logger";
import { BOOST_MIYO_COUNT } from "@/miyo/searchBoost/boostPool";
import {
  AI_BOOST_TIMEOUT_MS,
  JevBooster,
  RECENT_FILE_MIN_PROBABILITY,
} from "@/miyo/searchBoost/jevBooster";
import type { JevNoulAnswer, JevSearchQuestion } from "@/miyo/searchBoost/jevQuestions";
import type { NoteMatch, SearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { setSettings } from "@/settings/model";
import { readdirSync, readFileSync } from "fs";
import { type App, TFile } from "obsidian";
import path from "path";

jest.mock("@/logger", () => ({ logInfo: jest.fn() }));

type Answers = Record<string, JevNoulAnswer>;

const NOW = new Date(2026, 11, 2, 14, 32);

const vaultFiles = new Map<string, TFile>();

function vaultFile(filePath: string, ctime = 0): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(filePath);
  file.stat = { ctime, mtime: ctime, size: 100 };
  vaultFiles.set(filePath, file);
  return file;
}

const crm = vaultFile("CRM/Kowalczyk CRM.md");
const meeting = vaultFile("Meetings/Meeting with Kowalczyk.md");
const nameOnly = vaultFile("Kowalczyk org chart.canvas");
const contract = vaultFile("media/Vendor agreement.pdf", NOW.getTime());
const rows: NoteMatch[] = [
  { file: crm, miyoScore: 0.9, snippet: "Anna runs procurement" },
  { file: meeting, miyoScore: 0.5, snippet: "Discussed the renewal" },
  { file: nameOnly, miyoScore: null, snippet: null },
];

const app = {
  vault: { getName: () => "Work", getAbstractFileByPath: (path: string) => vaultFiles.get(path) },
  metadataCache: {
    getFileCache: (file: TFile) => (file === crm ? { frontmatter: { tags: ["crm"] } } : null),
  },
} as unknown as App;

const searchable: SearchableFiles = {
  files: [crm, meeting, contract],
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

function boosterWith(broca: jest.Mock) {
  return new JevBooster(app, searchable, { broca }, () => NOW);
}

describe("jevBooster", () => {
  beforeEach(() => jest.clearAllMocks());

  describe("JevBooster", () => {
    describe("constructor()", () => {
      it("is the search dialog's only caller of Jev, constructed in exactly one place, with the Brevilabs client passed in (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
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
        expect(filesWith(".broca<")).toEqual([path.join("searchBoost", "jevBooster.ts")]);
        expect(filesWith("new JevBooster(")).toEqual(["openMiyoNoteSearch.ts"]);
      });
    });

    describe("rerank()", () => {
      it("puts the candidates Jev judged first, most likely first with their probability, and keeps the other rows below in their order", async () => {
        const broca = jest.fn().mockResolvedValue({
          c0: { noul: 0.1 },
          c1: { noul: 0.6 },
          c3: { noul: 0.92 },
        });

        const reranked = await boosterWith(broca).rerank("the pdf i added today", rows);

        expect(reranked).toEqual([
          { file: contract, miyoScore: null, snippet: null, aiProbability: 0.92 },
          { ...rows[1], aiProbability: 0.6 },
          { ...rows[0], aiProbability: 0.1 },
          rows[2],
        ]);
      });

      it(`lifts a file only the newest-files pool brought in when Jev rates it at least ${RECENT_FILE_MIN_PROBABILITY * 100}%, and otherwise leaves it where the search listed it, or out (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
        const photo = vaultFile("media/Lisbon photo.png", NOW.getTime() - 1000);
        const daily = vaultFile("Daily/2026-12-01.md", NOW.getTime() - 2000);
        const listedDaily: NoteMatch = { file: daily, miyoScore: null, snippet: null };
        const booster = new JevBooster(
          app,
          { ...searchable, files: [crm, meeting, contract, photo, daily] },
          {
            broca: jest.fn().mockResolvedValue({
              c0: { noul: 0.2 },
              c1: { noul: 0.4 },
              c2: { noul: 0.3 },
              c3: { noul: RECENT_FILE_MIN_PROBABILITY },
              c4: { noul: 0.45 },
              c5: { noul: 0.45 },
            }),
          },
          () => NOW
        );

        const reranked = await booster.rerank("the pdf i added today", [...rows, listedDaily]);

        expect(reranked).toEqual([
          {
            file: contract,
            miyoScore: null,
            snippet: null,
            aiProbability: RECENT_FILE_MIN_PROBABILITY,
          },
          { ...rows[1], aiProbability: 0.4 },
          { ...rows[2], aiProbability: 0.3 },
          { ...rows[0], aiProbability: 0.2 },
          listedDaily,
        ]);
      });

      it("asks Jev about Miyo's notes, the file-name matches, and the newest files in one request, with each note's tags", async () => {
        const broca = jest.fn().mockResolvedValue({});

        await boosterWith(broca).rerank("the pdf i added today", rows);

        expect(broca).toHaveBeenCalledTimes(1);
        const [state, questions] = broca.mock.calls[0] as [
          unknown,
          Record<string, JevSearchQuestion>,
        ];
        expect(state).toEqual({
          query: "the pdf i added today",
          now: "2026-12-02 Wednesday 14:32, local time",
          vault: "Work",
        });
        expect(Object.values(questions).map(({ instructions }) => instructions.file.name)).toEqual([
          "Kowalczyk CRM.md",
          "Meeting with Kowalczyk.md",
          "Kowalczyk org chart.canvas",
          "Vendor agreement.pdf",
        ]);
        expect(questions.c0.instructions.file.tags).toEqual(["crm"]);
      });

      it("shows the Miyo snippet and score of a listed note that entered the pool from the newest files, while Jev still gets no snippet for it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const topMiyoRows: NoteMatch[] = Array.from({ length: BOOST_MIYO_COUNT }, (_, index) => ({
          file: vaultFile(`Notes/Note ${index}.md`),
          miyoScore: 0.9,
          snippet: "A closer match",
        }));
        const daily = vaultFile("Daily/2026-12-01.md", NOW.getTime());
        const listedDaily: NoteMatch = { file: daily, miyoScore: 0.01, snippet: "Lisbon trip" };
        const broca = jest.fn().mockResolvedValue({ c21: { noul: 0.8 } });
        const booster = new JevBooster(
          app,
          { ...searchable, files: [...topMiyoRows.map(({ file }) => file), daily] },
          { broca },
          () => NOW
        );

        const reranked = await booster.rerank("lisbon", [...topMiyoRows, listedDaily]);

        const questions = broca.mock.calls[0][1] as Record<string, JevSearchQuestion>;
        expect(questions.c21.instructions.file).toMatchObject({
          name: "2026-12-01.md",
          search_score: null,
        });
        expect(questions.c21.instructions.file).not.toHaveProperty("snippet");
        expect(reranked?.[0]).toEqual({ ...listedDaily, aiProbability: 0.8 });
      });

      it("neither asks Jev about nor lists a newest file deleted since the dialog opened, because choosing it would open nothing (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const deletedPhoto = vaultFile("media/Lisbon photo.png", NOW.getTime());
        const broca = jest.fn().mockResolvedValue({ c0: { noul: 0.4 }, c3: { noul: 0.9 } });
        const booster = new JevBooster(
          app,
          { ...searchable, files: [crm, meeting, contract, deletedPhoto] },
          { broca },
          () => NOW
        );
        vaultFiles.delete(deletedPhoto.path);

        const reranked = await booster.rerank("lisbon photo", rows);

        const questions = broca.mock.calls[0][1] as Record<string, JevSearchQuestion>;
        expect(Object.values(questions).map(({ instructions }) => instructions.file.name)).toEqual([
          "Kowalczyk CRM.md",
          "Meeting with Kowalczyk.md",
          "Kowalczyk org chart.canvas",
          "Vendor agreement.pdf",
        ]);
        expect(reranked?.map(({ file }) => file)).toEqual([contract, crm, meeting, nameOnly]);
      });

      it("sends Jev nothing about a note Miyo returned from a folder Copilot search leaves out, and keeps it below the judged rows (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const savedChat = vaultFile("copilot/copilot-conversations/Salary chat.md");
        const broca = jest.fn().mockResolvedValue({ c0: { noul: 0.7 } });
        const withSavedChat = [{ file: savedChat, miyoScore: 0.95, snippet: "salary" }, ...rows];

        const reranked = await boosterWith(broca).rerank("kowalczyk salary", withSavedChat);

        const questions = broca.mock.calls[0][1] as Record<string, JevSearchQuestion>;
        expect(Object.values(questions).map(({ instructions }) => instructions.file.name)).toEqual([
          "Kowalczyk CRM.md",
          "Meeting with Kowalczyk.md",
          "Kowalczyk org chart.canvas",
          "Vendor agreement.pdf",
        ]);
        expect(reranked?.map(({ file }) => file)).toEqual([crm, savedChat, meeting, nameOnly]);
      });

      it("keeps one Jev call in flight and starts only the newest of the queries that waited for it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const first = deferred<Answers>();
        const firstStarted = deferred<void>();
        const broca = jest
          .fn()
          .mockImplementationOnce(() => {
            firstStarted.resolve();
            return first.promise;
          })
          .mockResolvedValueOnce({ c0: { noul: 0.5 } });
        const booster = boosterWith(broca);

        const older = booster.rerank("kow", rows);
        const superseded = booster.rerank("kowal", rows);
        const newest = booster.rerank("kowalczyk", rows);
        await firstStarted.promise;
        expect(broca).toHaveBeenCalledTimes(1);
        first.resolve({ c0: { noul: 0.5 } });

        await expect(superseded).resolves.toBeNull();
        await expect(older).resolves.not.toBeNull();
        await expect(newest).resolves.not.toBeNull();
        expect(broca).toHaveBeenCalledTimes(2);
        expect(broca.mock.calls[1][0]).toMatchObject({ query: "kowalczyk" });
      });

      it("logs the query's length, pool sizes, and probabilities, but the query text only while debug is on, because the log goes into diagnostic reports (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const broca = jest.fn().mockResolvedValue({ c0: { noul: 0.4 }, c3: { noul: 0.92 } });

        setSettings({ debug: false });
        await boosterWith(broca).rerank("kowalczyk salary", rows);
        const quiet: unknown = (logInfo as jest.Mock).mock.calls.at(-1)?.[1];
        setSettings({ debug: true });
        await boosterWith(broca).rerank("kowalczyk salary", rows);
        const debug: unknown = (logInfo as jest.Mock).mock.calls.at(-1)?.[1];
        setSettings({ debug: false });

        expect(quiet).toMatchObject({
          queryLength: 16,
          poolSize: 4,
          poolSizeBySource: { miyo: 2, fileName: 1, created: 3, modified: 3 },
          probabilities: [0.92, 0.4],
        });
        expect(JSON.stringify(quiet)).not.toContain("kowalczyk");
        expect(debug).toMatchObject({ query: "kowalczyk salary" });
      });

      it.each([
        ["HTTP 429", new BrevilabsApiError("Too many requests", 429)],
        ["HTTP 502", new BrevilabsApiError("Bad gateway", 502)],
        ["a network failure", new Error("offline")],
        ["an answer with no usable probability", { c0: { noul: "high" }, c1: {} }],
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

        it(`gives no ranking once Jev takes ${AI_BOOST_TIMEOUT_MS} ms, and lets the next query call Jev (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
          const broca = jest
            .fn()
            .mockReturnValueOnce(new Promise<Answers>(() => undefined))
            .mockResolvedValueOnce({ c0: { noul: 0.5 } });
          const booster = boosterWith(broca);

          const hung = booster.rerank("kowalczyk", rows);
          await jest.advanceTimersByTimeAsync(AI_BOOST_TIMEOUT_MS);

          await expect(hung).resolves.toBeNull();
          await expect(booster.rerank("kowalczyk crm", rows)).resolves.not.toBeNull();
          expect(broca).toHaveBeenCalledTimes(2);
        });
      });
    });

    describe("cancel()", () => {
      it("sends nothing for a query still waiting for the call in flight once it is cancelled (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const first = deferred<Answers>();
        const broca = jest.fn().mockReturnValueOnce(first.promise);
        const booster = boosterWith(broca);
        const running = booster.rerank("kow", rows);
        const waiting = booster.rerank("kowalczyk", rows);

        booster.cancel();
        first.resolve({ c0: { noul: 0.5 } });

        await expect(waiting).resolves.toBeNull();
        await running;
        expect(broca).toHaveBeenCalledTimes(1);
      });
    });

    describe("logOpened()", () => {
      it("logs the opened file's pool sources, Miyo rank, and Jev rank", async () => {
        const booster = boosterWith(
          jest.fn().mockResolvedValue({ c0: { noul: 0.4 }, c3: { noul: 0.92 } })
        );
        await booster.rerank("the pdf i added today", rows);

        booster.logOpened(crm);

        expect(logInfo).toHaveBeenLastCalledWith("[Copilot search] Opened a result", {
          sources: ["miyo", "created", "modified"],
          miyoRank: 1,
          jevRank: 2,
        });
      });
    });
  });
});
