import MiniSearch from "minisearch";

export interface FileNameMatch {
  readonly path: string;
  readonly matchesEveryWord: boolean;
}

export interface RankedFileNameMatch<T> {
  readonly item: T;
  readonly matchesEveryWord: boolean;
}

export const EMPTY_FILE_NAME_MATCHES: readonly FileNameMatch[] = Object.freeze([]);

// Vowel signs and accents are marks, not letters; splitting on them breaks a Hindi word into consonants that match unrelated names.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
const WORD_SEPARATOR = /[^\p{L}\p{M}\p{N}]+/u;
const RECIPROCAL_RANK_OFFSET = 60;

function wordsOf(text: string): string[] {
  return text.toLowerCase().split(WORD_SEPARATOR).filter(Boolean);
}

function fileNameOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const extensionStart = name.lastIndexOf(".");
  return extensionStart > 0 ? name.slice(0, extensionStart) : name;
}

function allowedMistakes(word: string): number {
  // Near spellings of words of 3 letters or fewer cover most other short words, so they flood the list.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
  if (word.length <= 3) return 0;
  return word.length >= 8 ? 2 : 1;
}

function adjacentSwaps(word: string): string[] {
  return Array.from(
    { length: word.length - 1 },
    (_, i) => word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)
  );
}

export class FileNameIndex {
  private readonly index = new MiniSearch({
    fields: ["name"],
    tokenize: wordsOf,
    // MiniSearch's default fuzzy weight puts a misspelled rare name ("Pavlva") below every file named with a common word ("notes"),
    // and its length normalization puts a short near spelling above a longer name with the exact word.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
    searchOptions: { weights: { fuzzy: 1, prefix: 0 }, bm25: { k: 1.2, b: 0, d: 0.5 } },
  });

  constructor(private readonly paths: readonly string[]) {
    this.index.addAll(paths.map((path, id) => ({ id, name: fileNameOf(path) })));
  }

  match(query: string): readonly FileNameMatch[] {
    const queryWords = [...new Set(wordsOf(query))];
    if (queryWords.length === 0) return EMPTY_FILE_NAME_MATCHES;
    // MiniSearch counts swapped neighbouring letters as two mistakes, so "meetign" would miss "Meeting" without its swaps searched as words.
    // Swapping a doubled letter gives back a typed word, which would then count that word's matches twice.
    // A swap is weighted like MiniSearch's other one-mistake matches, or "Dairy" would rank level with "Diary" for a correctly typed "diary".
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
    const swaps = new Map(
      queryWords
        .filter((word) => allowedMistakes(word) === 1)
        .flatMap((word) => adjacentSwaps(word).map((swap): [string, string] => [swap, word]))
    );
    queryWords.forEach((word) => swaps.delete(word));
    const matches = this.index
      .search({
        combineWith: "OR",
        queries: [
          { queries: queryWords, fuzzy: allowedMistakes },
          { queries: [...swaps.keys()], boostTerm: (term) => term.length / (term.length + 1) },
        ],
      })
      .flatMap(({ id, queryTerms }) => {
        const matchedWords = new Set(queryTerms.map((term) => swaps.get(term) ?? term)).size;
        // A question's common words ("notes", "in", "I") each match many names, and those files would fill the rows beside Miyo's best results.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
        if (matchedWords * 2 < queryWords.length) return [];
        return [
          { path: this.paths[id as number], matchesEveryWord: matchedWords === queryWords.length },
        ];
      });
    return matches.length === 0 ? EMPTY_FILE_NAME_MATCHES : matches;
  }
}

function reciprocalRank(rank: number): number {
  return 1 / (RECIPROCAL_RANK_OFFSET + rank + 1);
}

export function fuseWithFileNameMatches<T>(
  searchResults: readonly T[],
  fileNameMatches: readonly RankedFileNameMatch<T>[]
): T[] {
  const scores = new Map<T, number>();
  searchResults.forEach((item, rank) => scores.set(item, reciprocalRank(rank)));
  fileNameMatches.forEach(({ item, matchesEveryWord }, rank) => {
    const searchScore = scores.get(item) ?? 0;
    // A question's words match many file names; adding both ranks for those files would push the search's own first result down.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
    scores.set(
      item,
      matchesEveryWord
        ? searchScore + reciprocalRank(rank)
        : Math.max(searchScore, reciprocalRank(rank))
    );
  });
  return [...scores].sort(([, a], [, b]) => b - a).map(([item]) => item);
}
