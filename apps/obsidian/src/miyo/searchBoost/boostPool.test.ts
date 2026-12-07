import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import {
  BOOST_FILE_NAME_COUNT,
  BOOST_MIYO_COUNT,
  buildBoostPool,
} from "@/miyo/searchBoost/boostPool";
import { TFile } from "obsidian";

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(path);
  file.stat = { ctime: 0, mtime: 0, size: 1 };
  return file;
}

function miyoRow(file: TFile, miyoScore: number, snippet = `${file.basename} snippet`): NoteMatch {
  return { file, miyoScore, snippet };
}

function namesOf(files: readonly { file: TFile }[]): string[] {
  return files.map(({ file }) => file.basename);
}

function numbered(prefix: string, count: number): TFile[] {
  return Array.from({ length: count }, (_, index) => vaultFile(`${prefix} ${index + 1}.md`));
}

describe("boostPool", () => {
  describe("buildBoostPool()", () => {
    it(`fills the pool with Miyo's top ${BOOST_MIYO_COUNT} notes, then the top ${BOOST_FILE_NAME_COUNT} file-name matches, at most ${BOOST_MIYO_COUNT + BOOST_FILE_NAME_COUNT} candidates`, () => {
      const miyo = numbered("Miyo", BOOST_MIYO_COUNT + 2).map((file, index) =>
        miyoRow(file, 1 - index / 100)
      );
      const names = numbered("Name", BOOST_FILE_NAME_COUNT + 2);

      const pool = buildBoostPool(miyo, names);

      expect(namesOf(pool)).toEqual([
        ...miyo.slice(0, BOOST_MIYO_COUNT).map(({ file }) => file.basename),
        ...names.slice(0, BOOST_FILE_NAME_COUNT).map(({ basename }) => basename),
      ]);
    });

    it("ranks Miyo's notes by Miyo's score after file-name matches were fused above them (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
      const nameOnly = { file: vaultFile("Kowalczyk CRM.md"), miyoScore: null, snippet: null };
      const fusedAbove = miyoRow(vaultFile("Meeting with Kowalczyk.md"), 0.4);
      const miyoTop = miyoRow(vaultFile("Freight renewal.md"), 0.9);

      const pool = buildBoostPool([nameOnly, fusedAbove, miyoTop], []);

      expect(pool).toEqual([
        { file: miyoTop.file, miyoScore: 0.9, miyoRank: 1, snippet: "Freight renewal snippet" },
        {
          file: fusedAbove.file,
          miyoScore: 0.4,
          miyoRank: 2,
          snippet: "Meeting with Kowalczyk snippet",
        },
      ]);
    });

    it("gives a file only the file-name matcher found no Miyo score, rank, or snippet", () => {
      const named = vaultFile("Kowalczyk CRM.md");

      expect(buildBoostPool([], [named])).toEqual([
        { file: named, miyoScore: null, miyoRank: null, snippet: null },
      ]);
    });

    it("lists a file both Miyo and the file-name matcher found once, at Miyo's place with its Miyo details, and counts it against the file-name matches", () => {
      const pdf = vaultFile("media/Vendor agreement.pdf");
      const names = numbered("Name", BOOST_FILE_NAME_COUNT);

      const pool = buildBoostPool([miyoRow(pdf, 0.2)], [pdf, ...names]);

      expect(pool[0]).toEqual({
        file: pdf,
        miyoScore: 0.2,
        miyoRank: 1,
        snippet: "Vendor agreement snippet",
      });
      expect(namesOf(pool)).toEqual([
        "Vendor agreement",
        ...names.slice(0, BOOST_FILE_NAME_COUNT - 1).map(({ basename }) => basename),
      ]);
    });
  });
});
