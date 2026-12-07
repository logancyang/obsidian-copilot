import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import type { TFile } from "obsidian";

export const BOOST_MIYO_COUNT = 20;
export const BOOST_FILE_NAME_COUNT = 5;

export interface BoostCandidate {
  readonly file: TFile;
  readonly miyoScore: number | null;
  readonly miyoRank: number | null;
  readonly snippet: string | null;
}

export function buildBoostPool(
  rows: readonly NoteMatch[],
  fileNameMatches: readonly TFile[]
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
      pool.set(file, { file, miyoScore, miyoRank: index + 1, snippet })
    );
  for (const file of fileNameMatches.slice(0, BOOST_FILE_NAME_COUNT)) {
    if (!pool.has(file)) pool.set(file, { file, miyoScore: null, miyoRank: null, snippet: null });
  }
  return [...pool.values()];
}
