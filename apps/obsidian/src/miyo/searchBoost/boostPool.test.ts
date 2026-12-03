import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import {
  BOOST_CREATED_COUNT,
  BOOST_FILE_NAME_COUNT,
  BOOST_MIYO_COUNT,
  BOOST_MODIFIED_COUNT,
  BOOST_POOL_SIZE,
  buildBoostPool,
} from "@/miyo/searchBoost/boostPool";
import { TFile } from "obsidian";

function vaultFile(path: string, ctime = 0, mtime = ctime): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(path);
  file.stat = { ctime, mtime, size: 1 };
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
    it("fills the pool with Miyo's top notes, then file-name matches, then the newest created files, each up to its own limit", () => {
      const miyo = numbered("Miyo", BOOST_MIYO_COUNT + 2).map((file, index) =>
        miyoRow(file, 1 - index / 100)
      );
      const names = numbered("Name", BOOST_FILE_NAME_COUNT + 2);
      const created = Array.from({ length: BOOST_CREATED_COUNT + 2 }, (_, index) =>
        vaultFile(`Created ${index + 1}.md`, 1000 - index)
      );

      const pool = buildBoostPool(miyo, names, created);

      expect(namesOf(pool)).toEqual([
        ...miyo.slice(0, BOOST_MIYO_COUNT).map(({ file }) => file.basename),
        ...names.slice(0, BOOST_FILE_NAME_COUNT).map(({ basename }) => basename),
        ...created.slice(0, BOOST_CREATED_COUNT).map(({ basename }) => basename),
      ]);
      expect(pool.map(({ sources }) => sources[0])).toEqual([
        ...Array<string>(BOOST_MIYO_COUNT).fill("miyo"),
        ...Array<string>(BOOST_FILE_NAME_COUNT).fill("fileName"),
        ...Array<string>(BOOST_CREATED_COUNT).fill("created"),
      ]);
    });

    it(`marks the ${BOOST_MODIFIED_COUNT} most recently modified files as modified-date candidates`, () => {
      const edited = Array.from({ length: BOOST_MODIFIED_COUNT + 1 }, (_, index) =>
        vaultFile(`Edited ${index + 1}.md`, 0, 5000 - index)
      );
      const created = vaultFile("Created.md", 9000, 0);

      const pool = buildBoostPool([], [], [...edited, created]);

      expect(namesOf(pool.filter(({ sources }) => sources.includes("modified")))).toEqual(
        edited.slice(0, BOOST_MODIFIED_COUNT).map(({ basename }) => basename)
      );
    });

    it("ranks Miyo's notes by Miyo's score after file-name matches were fused above them (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
      const nameOnly = { file: vaultFile("Kowalczyk CRM.md"), miyoScore: null, snippet: null };
      const fusedAbove = miyoRow(vaultFile("Meeting with Kowalczyk.md"), 0.4);
      const miyoTop = miyoRow(vaultFile("Freight renewal.md"), 0.9);

      const pool = buildBoostPool([nameOnly, fusedAbove, miyoTop], [], []);

      expect(pool).toEqual([
        {
          file: miyoTop.file,
          sources: ["miyo"],
          miyoScore: 0.9,
          miyoRank: 1,
          snippet: "Freight renewal snippet",
        },
        {
          file: fusedAbove.file,
          sources: ["miyo"],
          miyoScore: 0.4,
          miyoRank: 2,
          snippet: "Meeting with Kowalczyk snippet",
        },
      ]);
    });

    it("gives a file only a file-name or date source found no Miyo score, rank, or snippet", () => {
      const named = vaultFile("Kowalczyk CRM.md", 10);

      expect(buildBoostPool([], [named], [named])).toEqual([
        {
          file: named,
          sources: ["fileName", "created", "modified"],
          miyoScore: null,
          miyoRank: null,
          snippet: null,
        },
      ]);
    });

    it("lists a file several sources found once, at its first source's place, with its Miyo details and every source", () => {
      const pdf = vaultFile("media/Vendor agreement.pdf", 500, 500);
      const older = vaultFile("Older.md", 1, 1);

      const pool = buildBoostPool([miyoRow(pdf, 0.2)], [pdf], [older, pdf]);

      expect(pool).toEqual([
        {
          file: pdf,
          sources: ["miyo", "fileName", "created", "modified"],
          miyoScore: 0.2,
          miyoRank: 1,
          snippet: "Vendor agreement snippet",
        },
        {
          file: older,
          sources: ["created", "modified"],
          miyoScore: null,
          miyoRank: null,
          snippet: null,
        },
      ]);
    });

    it(`stops at ${BOOST_POOL_SIZE} candidates, leaving out the sources that come last`, () => {
      const miyo = numbered("Miyo", BOOST_MIYO_COUNT).map((file) => miyoRow(file, 0.5));
      const names = numbered("Name", BOOST_FILE_NAME_COUNT);
      const created = Array.from({ length: BOOST_CREATED_COUNT }, (_, index) =>
        vaultFile(`Created ${index + 1}.md`, 1000 + index, 0)
      );
      const modified = Array.from({ length: BOOST_MODIFIED_COUNT }, (_, index) =>
        vaultFile(`Modified ${index + 1}.md`, 0, 5000 + index)
      );

      const pool = buildBoostPool(miyo, names, [...created, ...modified]);

      expect(pool).toHaveLength(BOOST_POOL_SIZE);
      expect(pool.filter(({ sources }) => sources.includes("modified"))).toEqual([]);
    });
  });
});
