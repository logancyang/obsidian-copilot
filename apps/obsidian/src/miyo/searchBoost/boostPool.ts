import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import type { TFile } from "obsidian";

export const BOOST_MIYO_COUNT = 20;
export const BOOST_FILE_NAME_COUNT = 5;
export const BOOST_CREATED_COUNT = 15;
export const BOOST_MODIFIED_COUNT = 5;
export const BOOST_POOL_SIZE = 40;

export type BoostSource = "miyo" | "fileName" | "created" | "modified";

export interface BoostCandidate {
  readonly file: TFile;
  readonly sources: BoostSource[];
  readonly miyoScore: number | null;
  readonly miyoRank: number | null;
  readonly snippet: string | null;
}

function newest(files: readonly TFile[], time: "ctime" | "mtime", count: number): TFile[] {
  return [...files].sort((a, b) => b.stat[time] - a.stat[time]).slice(0, count);
}

export function buildBoostPool(
  rows: readonly NoteMatch[],
  fileNameMatches: readonly TFile[],
  files: readonly TFile[]
): BoostCandidate[] {
  const pool = new Map<TFile, BoostCandidate>();
  // The dialog's list fuses file-name matches into Miyo's order, so Miyo's own rank is recovered from its scores.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
  const miyoRows = rows.flatMap(({ file, miyoScore, snippet }) =>
    miyoScore === null ? [] : [{ file, miyoScore, snippet }]
  );
  miyoRows
    .sort((a, b) => b.miyoScore - a.miyoScore)
    .slice(0, BOOST_MIYO_COUNT)
    .forEach(({ file, miyoScore, snippet }, index) =>
      pool.set(file, { file, sources: ["miyo"], miyoScore, miyoRank: index + 1, snippet })
    );
  const add = (source: BoostSource, candidates: readonly TFile[]) => {
    for (const file of candidates) {
      const listed = pool.get(file);
      if (listed) listed.sources.push(source);
      else if (pool.size < BOOST_POOL_SIZE) {
        pool.set(file, { file, sources: [source], miyoScore: null, miyoRank: null, snippet: null });
      }
    }
  };
  add("fileName", fileNameMatches.slice(0, BOOST_FILE_NAME_COUNT));
  add("created", newest(files, "ctime", BOOST_CREATED_COUNT));
  add("modified", newest(files, "mtime", BOOST_MODIFIED_COUNT));
  return [...pool.values()];
}
