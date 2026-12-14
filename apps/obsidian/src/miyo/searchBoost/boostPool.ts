import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import type { TFile } from "obsidian";

export const BOOST_MIYO_COUNT = 20;
export const BOOST_FILE_NAME_COUNT = 5;

export interface BoostCandidate {
  readonly file: TFile;
  readonly miyoRank: number | null;
  readonly passage: string;
}

export function buildBoostPool(
  rows: readonly NoteMatch[],
  fileNameMatches: readonly TFile[]
): BoostCandidate[] {
  const pool = new Map<TFile, BoostCandidate>();
  // The dialog's list fuses file-name matches into Miyo's order, so Miyo's own rank is recovered from its scores.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
  const miyoRows = rows.flatMap(({ file, miyoScore, passage = "" }) =>
    miyoScore === null ? [] : [{ file, miyoScore, passage }]
  );
  miyoRows
    .sort((a, b) => b.miyoScore - a.miyoScore)
    .slice(0, BOOST_MIYO_COUNT)
    .forEach(({ file, passage }, index) => pool.set(file, { file, miyoRank: index + 1, passage }));
  for (const file of fileNameMatches.slice(0, BOOST_FILE_NAME_COUNT)) {
    if (!pool.has(file)) pool.set(file, { file, miyoRank: null, passage: "" });
  }
  return [...pool.values()];
}
