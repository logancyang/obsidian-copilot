import { prepareFuzzySearch } from "obsidian";

const RECIPROCAL_RANK_OFFSET = 60;

// Copilot search must find every file Obsidian's Quick Switcher finds by name, and a word-level typo matcher missed a surname inside an email-address file name ("brannigan" in "mrbrannigan@example.com").
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1151
export function rankFileNames<T extends { readonly basename: string }>(
  items: readonly T[],
  query: string
): T[] {
  const fuzzy = prepareFuzzySearch(query);
  return items
    .flatMap((item) => {
      const match = fuzzy(item.basename);
      return match ? [{ item, score: match.score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

function reciprocalRank(rank: number): number {
  return 1 / (RECIPROCAL_RANK_OFFSET + rank + 1);
}

export function fuseWithFileNameMatches<T>(
  searchResults: readonly T[],
  fileNameMatches: readonly T[]
): T[] {
  const scores = new Map<T, number>();
  searchResults.forEach((item, rank) => scores.set(item, reciprocalRank(rank)));
  fileNameMatches.forEach((item, rank) =>
    scores.set(item, (scores.get(item) ?? 0) + reciprocalRank(rank))
  );
  return [...scores].sort(([, a], [, b]) => b - a).map(([item]) => item);
}
