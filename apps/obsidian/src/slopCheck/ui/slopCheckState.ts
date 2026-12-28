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

export interface PatternShare {
  pattern: PatternKey;
  strength: Strength;
  marks: number;
  points: number;
}

export interface PassageScore {
  from: number;
  to: number;
  sentences: number;
  score: number;
}

export interface SlopReading {
  lang: Lang;
  score: number;
  passages: readonly PassageScore[];
  marks: readonly SlopMark[];
  patterns: readonly PatternShare[];
  dismissed: number;
}

export type SlopCheckFailure = "unreachable" | "license" | "limit";

export type SlopCheckState =
  | { kind: "nothingToCheck" }
  | { kind: "otherLanguage" }
  | { kind: "checking"; checked: number; sentences: number }
  | { kind: "failed"; failure: SlopCheckFailure }
  | { kind: "ready"; reading: SlopReading; recheck: "none" | "running" | SlopCheckFailure };
