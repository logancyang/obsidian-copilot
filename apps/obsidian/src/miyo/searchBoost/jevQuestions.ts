import type { BoostCandidate } from "@/miyo/searchBoost/boostPool";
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

const DAY_MS = 86_400_000;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function calendarDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function relativeDay(timestamp: number, now: Date): string {
  const date = new Date(timestamp);
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const difference = Math.round((day - today) / DAY_MS);
  if (difference === 0) return "today";
  if (difference === -1) return "yesterday";
  if (difference === 1) return "tomorrow";
  return difference < 0 ? `${-difference} days ago` : `in ${difference} days`;
}

function localDate(timestamp: number, now: Date): string {
  const date = new Date(timestamp);
  return `${calendarDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())} (${relativeDay(timestamp, now)})`;
}

function fileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function buildJevRequest(
  query: string,
  vault: string,
  pool: readonly BoostCandidate[],
  now: Date,
  tagsOf: (file: TFile) => string[]
): { state: JevSearchState; questions: Record<string, JevSearchQuestion> } {
  const weekday = now.toLocaleDateString("en-US", { weekday: "long" });
  const state = {
    query,
    now: `${calendarDate(now)} ${weekday} ${pad(now.getHours())}:${pad(now.getMinutes())}, local time`,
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
          created: localDate(file.stat.ctime, now),
          modified: localDate(file.stat.mtime, now),
          size: fileSize(file.stat.size),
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
