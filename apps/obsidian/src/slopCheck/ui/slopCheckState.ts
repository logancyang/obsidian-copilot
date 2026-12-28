import type { Lang, PatternKey, Strength } from "@/slopCheck/ui/patterns";

export interface MarkPiece {
  from: number;
  to: number;
  text: string;
}

export interface SlopMark {
  id: string;
  pattern: PatternKey;
  strength: Strength;
  from: number;
  to: number;
  pieces: readonly MarkPiece[];
}

export interface SlopReading {
  lang: Lang;
  score: number;
  marks: readonly SlopMark[];
  unmarked: readonly PatternKey[];
  dismissed: number;
}

export type SlopCheckFailure = "unreachable" | "license" | "limit";

export type SlopCheckState =
  | { kind: "nothingToCheck" }
  | { kind: "otherLanguage" }
  | { kind: "checking"; checked: number; sentences: number }
  | { kind: "failed"; failure: SlopCheckFailure }
  | { kind: "ready"; reading: SlopReading; recheck: "none" | "running" | SlopCheckFailure };

export const FAILURES: Record<SlopCheckFailure, string> = {
  unreachable: "Brevilabs didn’t answer. Check your connection and try again.",
  license: "Brevilabs didn’t accept your license for this check.",
  limit: "You’ve reached this hour’s limit for checks. Try again later.",
};

export const hasFailed = (state: SlopCheckState): boolean =>
  state.kind === "failed" || (state.kind === "ready" && state.recheck in FAILURES);

export type SlopPanel =
  | { kind: "noNote" }
  | { kind: "start"; longNote?: number }
  | { kind: "open"; note: string; state: SlopCheckState; openedId?: string };
