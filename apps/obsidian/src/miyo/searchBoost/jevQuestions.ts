import type { BoostCandidate } from "@/miyo/searchBoost/boostPool";
import { formatBytes } from "@/utils/formatBytes";
import { DateTime } from "luxon";
import type { TFile } from "obsidian";

export interface JevSearchState {
  query: string;
  now: string;
  vault: string;
}

interface JevFileQuestion {
  name: string;
  folder: string;
  type: string;
  created: string;
  modified: string;
  size: string;
  tags: string[];
  search_score: number | null;
  search_rank: number | null;
  snippet?: string;
}

export interface JevSearchQuestion {
  type: "noul";
  instructions: { ask: string; file: JevFileQuestion };
  criteria: { true: string; false: string };
}

export interface JevNoulAnswer {
  noul?: number;
}

function localDate(timestamp: number, now: DateTime): string {
  const date = DateTime.fromMillis(timestamp);
  const relative = date.toRelativeCalendar({ base: now, unit: "days", locale: "en-US" });
  return `${date.toFormat("yyyy-MM-dd HH:mm")} (${relative})`;
}

export function buildJevRequest(
  query: string,
  vault: string,
  pool: readonly BoostCandidate[],
  now: Date,
  tagsOf: (file: TFile) => string[]
): { state: JevSearchState; questions: Record<string, JevSearchQuestion> } {
  const localNow = DateTime.fromJSDate(now).setLocale("en-US");
  const state = {
    query,
    now: `${localNow.toFormat("yyyy-MM-dd cccc HH:mm")}, local time`,
    vault,
  };
  const questions: Record<string, JevSearchQuestion> = {};
  pool.forEach(({ file, miyoScore, miyoRank, snippet }, index) => {
    questions[`c${index}`] = {
      type: "noul",
      instructions: {
        ask: "Is this file what the user is searching for?",
        file: {
          name: file.name,
          folder: file.path.slice(0, Math.max(0, file.path.lastIndexOf("/"))),
          type: file.extension.toLowerCase(),
          created: localDate(file.stat.ctime, localNow),
          modified: localDate(file.stat.mtime, localNow),
          size: formatBytes(file.stat.size),
          tags: tagsOf(file),
          search_score: miyoScore === null ? null : Math.round(miyoScore * 10_000) / 10_000,
          search_rank: miyoRank,
          // Miyo's short snippet is the only file text sent; without it Jev ranks content queries below Miyo alone.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
          ...(snippet ? { snippet } : {}),
        },
      },
      criteria: {
        true: "The file matches what the query describes, by content, name, type, or time",
        false: "The file does not match one or more things the query asks for",
      },
    };
  });
  return { state, questions };
}

export function parseJevProbabilities(
  pool: readonly BoostCandidate[],
  answers: Record<string, JevNoulAnswer>
): Map<TFile, number> {
  const probabilities = new Map<TFile, number>();
  Object.entries(answers).forEach(([id, { noul }]) => {
    const candidate = pool[Number(id.slice(1))];
    if (candidate && typeof noul === "number" && Number.isFinite(noul)) {
      probabilities.set(candidate.file, noul);
    }
  });
  return probabilities;
}
