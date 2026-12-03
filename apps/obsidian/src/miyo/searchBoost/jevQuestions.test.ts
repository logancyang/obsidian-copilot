import type { BoostCandidate } from "@/miyo/searchBoost/boostPool";
import { buildJevRequest, parseJevProbabilities } from "@/miyo/searchBoost/jevQuestions";
import { TFile } from "obsidian";

const NOW = new Date(2026, 11, 2, 14, 32);

function vaultFile(path: string, ctime: Date, mtime: Date, size: number): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(path);
  file.stat = { ctime: ctime.getTime(), mtime: mtime.getTime(), size };
  return file;
}

const contract = vaultFile(
  "media/Vendor agreement.PDF",
  new Date(2026, 11, 2, 9, 5),
  new Date(2026, 11, 2, 9, 5),
  2_100_000
);
const crm = vaultFile(
  "Kowalczyk CRM.md",
  new Date(2026, 10, 29, 23, 50),
  new Date(2026, 11, 1, 8, 0),
  840
);

const fromMiyo: BoostCandidate = {
  file: crm,
  sources: ["miyo", "fileName"],
  miyoScore: 0.834567,
  miyoRank: 1,
  snippet: "Anna Kowalczyk runs procurement",
};
const recentOnly: BoostCandidate = {
  file: contract,
  sources: ["created"],
  miyoScore: null,
  miyoRank: null,
  snippet: null,
};

function tagsOf(file: TFile): string[] {
  return file === crm ? ["crm", "client"] : [];
}

describe("jevQuestions", () => {
  describe("buildJevRequest()", () => {
    it("sends the query, the local time with its weekday, and the vault name as the state Jev judges against", () => {
      const { state } = buildJevRequest("the pdf i added today", "Work", [], NOW, tagsOf);

      expect(state).toEqual({
        query: "the pdf i added today",
        now: "2026-12-02 Wednesday 14:32, local time",
        vault: "Work",
      });
    });

    it("asks one question per candidate with its metadata, Miyo score and rank, and Miyo's snippet", () => {
      const { questions } = buildJevRequest("kowalczyk", "Work", [fromMiyo], NOW, tagsOf);

      expect(questions).toEqual({
        c0: {
          type: "noul",
          instructions: {
            ask: "Is this file what the user is searching for?",
            file: {
              name: "Kowalczyk CRM.md",
              folder: "",
              type: "md",
              created: "2026-11-29 23:50 (3 days ago)",
              modified: "2026-12-01 08:00 (yesterday)",
              size: "840 B",
              tags: ["crm", "client"],
              search_score: 0.8346,
              search_rank: 1,
              snippet: "Anna Kowalczyk runs procurement",
            },
          },
          criteria: {
            true: "The file matches what the query describes, by content, name, type, or time",
            false: "The file does not match one or more things the query asks for",
          },
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/516 sends no Miyo score, rank, or snippet for a candidate Miyo did not find, and no file content for any candidate", () => {
      const { questions } = buildJevRequest(
        "the pdf i added today",
        "Work",
        [recentOnly],
        NOW,
        tagsOf
      );

      expect(questions.c0.instructions.file).toEqual({
        name: "Vendor agreement.PDF",
        folder: "media",
        type: "pdf",
        created: "2026-12-02 09:05 (today)",
        modified: "2026-12-02 09:05 (today)",
        size: "2.1 MB",
        tags: [],
        search_score: null,
        search_rank: null,
      });
    });

    it("writes sizes in bytes, kilobytes, or megabytes", () => {
      const sizes = [999, 12_345, 3_000_000].map((size) => {
        const file = vaultFile("Note.md", NOW, NOW, size);
        const { questions } = buildJevRequest(
          "note",
          "Work",
          [{ ...recentOnly, file }],
          NOW,
          tagsOf
        );
        return questions.c0.instructions.file.size;
      });

      expect(sizes).toEqual(["999 B", "12.3 KB", "3.0 MB"]);
    });
  });

  describe("parseJevProbabilities()", () => {
    it("maps each answered question back to its candidate's file", () => {
      expect(
        parseJevProbabilities([fromMiyo, recentOnly], { c0: { noul: 0.12 }, c1: { noul: 0.92 } })
      ).toEqual(
        new Map([
          [crm, 0.12],
          [contract, 0.92],
        ])
      );
    });

    it("skips answers without a finite probability and answers to questions it did not ask", () => {
      expect(
        parseJevProbabilities([fromMiyo, recentOnly], {
          c0: { noul: Number.NaN },
          c1: {},
          c7: { noul: 1 },
          extra: { noul: 1 },
        })
      ).toEqual(new Map());
    });
  });
});
