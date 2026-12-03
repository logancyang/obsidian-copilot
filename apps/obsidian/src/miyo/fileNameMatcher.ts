export interface FileNameMatch {
  readonly path: string;
  readonly matchesEveryWord: boolean;
}

export interface RankedFileNameMatch<T> {
  readonly item: T;
  readonly matchesEveryWord: boolean;
}

interface IndexedWord {
  readonly word: string;
  readonly files: readonly number[];
}

export const EMPTY_FILE_NAME_MATCHES: readonly FileNameMatch[] = Object.freeze([]);

// Vowel signs and accents are marks, not letters; splitting on them breaks a Hindi word into consonants that match unrelated names.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
const WORD_SEPARATOR = /[^\p{L}\p{M}\p{N}]+/u;
const RECIPROCAL_RANK_OFFSET = 60;

function wordsOf(text: string): Set<string> {
  return new Set(text.toLowerCase().split(WORD_SEPARATOR).filter(Boolean));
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

function mistakesBetween(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowBest = i;
    for (let j = 1; j <= b.length; j++) {
      let mistakes = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        mistakes = Math.min(mistakes, beforePrevious[j - 2] + 1);
      }
      current.push(mistakes);
      rowBest = Math.min(rowBest, mistakes);
    }
    if (rowBest > limit) return limit + 1;
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length];
}

export class FileNameIndex {
  private readonly wordsByLength = new Map<number, IndexedWord[]>();

  constructor(private readonly paths: readonly string[]) {
    const filesByWord = new Map<string, number[]>();
    paths.forEach((path, file) => {
      for (const word of wordsOf(fileNameOf(path))) {
        const files = filesByWord.get(word) ?? [];
        files.push(file);
        filesByWord.set(word, files);
      }
    });
    for (const [word, files] of filesByWord) {
      const sameLength = this.wordsByLength.get(word.length) ?? [];
      sameLength.push({ word, files });
      this.wordsByLength.set(word.length, sameLength);
    }
  }

  match(query: string): readonly FileNameMatch[] {
    const queryWords = wordsOf(query);
    const scores = new Map<number, number>();
    const matchedWordCounts = new Map<number, number>();
    for (const queryWord of queryWords) {
      const limit = allowedMistakes(queryWord);
      const bestByFile = new Map<number, number>();
      for (let length = queryWord.length - limit; length <= queryWord.length + limit; length++) {
        for (const { word, files } of this.wordsByLength.get(length) ?? []) {
          const mistakes = mistakesBetween(queryWord, word, limit);
          if (mistakes > limit) continue;
          // A word in few file names identifies the note; one in many, like "interview", barely narrows it.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
          const rarity = Math.log(1 + this.paths.length / files.length);
          const weight = (rarity * (queryWord.length - mistakes)) / queryWord.length;
          for (const file of files) {
            bestByFile.set(file, Math.max(bestByFile.get(file) ?? 0, weight));
          }
        }
      }
      for (const [file, weight] of bestByFile) {
        scores.set(file, (scores.get(file) ?? 0) + weight);
        matchedWordCounts.set(file, (matchedWordCounts.get(file) ?? 0) + 1);
      }
    }
    const matches = [...scores].filter(
      // A question's common words ("notes", "in", "I") each match many names, and those files would fill the rows beside Miyo's best results.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
      ([file]) => (matchedWordCounts.get(file) ?? 0) * 2 >= queryWords.size
    );
    if (matches.length === 0) return EMPTY_FILE_NAME_MATCHES;
    return matches
      .sort(([, a], [, b]) => b - a)
      .map(([file]) => ({
        path: this.paths[file],
        matchesEveryWord: matchedWordCounts.get(file) === queryWords.size,
      }));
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
