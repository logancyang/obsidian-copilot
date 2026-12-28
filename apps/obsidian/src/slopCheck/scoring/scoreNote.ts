import {
  overlaps,
  textLang,
  toSource,
  UNIT,
  type Line,
  type Prose,
  type Span,
} from "@/slopCheck/scoring/prose";
import { revealsOf } from "@/slopCheck/scoring/reveals";
import { PIECES_IN_A_BEAT, tempoOf } from "@/slopCheck/scoring/tempo";
import { AI_PATTERNS, strengthOf, type PatternKey } from "@/slopCheck/ui/patterns";
import type { SlopMark, SlopReading } from "@/slopCheck/ui/slopCheckState";

export type FoundPattern = Exclude<PatternKey, "beat" | "punch">;

export interface Answer {
  pattern: FoundPattern | null;
  sure: number;
}

interface Hit extends Span {
  pattern: PatternKey;
  amount: number;
  pieces: readonly Span[];
}

interface NamedHit extends Hit {
  id: string;
}

export interface NoteToScore {
  prose: Prose;
  answerTo: (sentence: string) => Answer | undefined;
  dismissed: ReadonlySet<string>;
}

const PASSAGE_SENTENCES = 6;

const spanOf = ({ from, to }: Span): Span => ({ from, to });

// The score was tested on passages of about six sentences and climbs with length, so a longer note is scored in passages of that size and averaged.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
function passagesOf(lines: readonly Line[]) {
  const count = Math.max(1, Math.round(lines.length / PASSAGE_SENTENCES));
  const edge = (i: number) => Math.round((i * lines.length) / count);
  return Array.from({ length: count }, (_, i) => {
    const part = lines.slice(edge(i), edge(i + 1));
    return { from: part[0].from, to: part.at(-1)!.to, sentences: part.length };
  });
}

function foundHits({ prose, answerTo }: NoteToScore): Hit[] {
  const hits: Hit[] = [];
  let single: { hit: Hit; line: number; block: number } | undefined;
  prose.lines.forEach(({ from, to, text, block }, line) => {
    const answer = answerTo(text);
    if (!answer?.pattern) return;
    const { pattern, sure } = answer;
    const joined =
      single?.line === line - 1 && single.block === block && single.hit.pattern === pattern;
    if (single && joined) {
      const { hit } = single;
      single = undefined;
      hit.to = to;
      hit.pieces = [spanOf(hit)];
      hit.amount = Math.max(hit.amount, sure);
      return;
    }
    const hit: Hit = { pattern, from, to, amount: sure, pieces: [{ from, to }] };
    single = { hit, line, block };
    hits.push(hit);
  });
  return hits;
}

// Chinese has no space between sentences, so lines that ran under the full stop would join two marks into one.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const FINAL_STOP = /[。.！？!?…]+[”」』’）)"\]]*$/;

export function scoreNote(note: NoteToScore): SlopReading {
  const { prose, dismissed } = note;
  const { text, lines } = prose;
  const lang = textLang(text);
  const seen = new Map<string, number>();
  const named = (hit: Hit): NamedHit => {
    const words = `${hit.pattern}:${text.slice(hit.from, hit.to)}`;
    const nth = (seen.get(words) ?? 0) + 1;
    seen.set(words, nth);
    return { ...hit, id: `${words}:${nth}` };
  };
  const waved: NamedHit[] = [];
  const kept = (hit: NamedHit) => {
    if (!dismissed.has(hit.id)) return true;
    waved.push(hit);
    return false;
  };

  const found = foundHits(note).map(named).filter(kept);
  const drumRolls = revealsOf(text, lang)
    .map((reveal) => {
      const whole = { from: reveal.buildup, to: reveal.to };
      const at = found.some((hit) => overlaps(hit, whole)) ? spanOf(reveal) : whole;
      return named({ ...at, pattern: "punch", amount: reveal.lands ? 2 : 1, pieces: [at] });
    })
    .filter(kept);
  const tempo = tempoOf(text, lang);
  const beats = tempo.runs.map((run) => named({ ...run, pattern: "beat", amount: 1 }));
  const shownBeats = beats.filter(kept);
  const dismissedBeats = beats.filter((run) => !shownBeats.includes(run));

  const marked: NamedHit[] = [...found];
  const points = new Map<PatternKey, number>();
  const passages = passagesOf(lines).map(({ from, to, sentences }) => {
    const inside = (hit: Hit) => hit.from >= from && hit.from < to;
    const units = Math.max((to - from) / UNIT[lang], 1);
    const amounts = new Map<PatternKey, number>();
    for (const { pattern, amount } of found.filter(inside)) {
      amounts.set(pattern, (amounts.get(pattern) ?? 0) + amount / units);
    }
    const rolls = drumRolls.filter(inside);
    // One colon or dash that holds back the point is normal in anyone's writing, so the first in a passage is free.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
    const extraRolls = rolls.reduce((sum, { amount }) => sum + amount, 0) - 1;
    if (extraRolls > 0) {
      amounts.set("punch", extraRolls / units);
      marked.push(...rolls);
    }
    const shares = new Map([...amounts].map(([pattern, n]) => [pattern, 1 - 0.5 ** n]));
    const beatSentences = tempo.sentences.filter((s) => s.from >= from && s.from < to);
    const forced = beatSentences
      .filter((sentence) => !dismissedBeats.some((run) => overlaps(run, sentence)))
      .reduce((total, sentence) => total + sentence.forced, 0);
    if (forced > 0) shares.set("beat", forced / beatSentences.length);

    let sum = 0;
    let strong = 0;
    for (const [pattern, share] of shares) {
      const added = AI_PATTERNS[pattern].points[lang] * share;
      sum += added;
      if (added >= 1) strong += 1;
      points.set(pattern, (points.get(pattern) ?? 0) + (added * sentences) / lines.length);
    }
    const together = sum * (1 + 0.25 * Math.max(strong - 1, 0));
    return {
      ...toSource(prose, { from, to }),
      sentences,
      score: 100 * (1 - Math.exp(-together / 20)),
    };
  });

  // Fewer than three lines under a run of text show no beat, so what is left of a beat between other marks counts in the score without being marked. Words whose mark was dismissed stay clean, or dismissing one mark would bring up another.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
  for (const run of shownBeats) {
    const pieces = run.pieces.filter(
      (piece) => ![...marked, ...waved].some((hit) => overlaps(hit, piece))
    );
    if (pieces.length >= PIECES_IN_A_BEAT) marked.push({ ...run, pieces });
  }
  const marks = marked
    .sort((a, b) => a.from - b.from)
    .map(
      (hit): SlopMark => ({
        id: hit.id,
        pattern: hit.pattern,
        strength: strengthOf(hit.pattern, lang),
        ...toSource(prose, hit),
        pieces: hit.pieces.map(({ from, to }) => {
          const piece = text.slice(from, to).replace(FINAL_STOP, "");
          return { ...toSource(prose, { from, to: from + piece.length }), text: piece };
        }),
      })
    );
  const patterns = [...new Set([...marks.map(({ pattern }) => pattern), ...points.keys()])]
    .map((pattern) => ({
      pattern,
      strength: strengthOf(pattern, lang),
      marks: marks.filter((mark) => mark.pattern === pattern).length,
      points: points.get(pattern) ?? 0,
    }))
    .sort((a, b) => b.points - a.points);
  const score = passages.reduce((sum, p) => sum + p.score * p.sentences, 0) / lines.length;
  return { lang, score: Math.round(score), passages, marks, patterns, dismissed: waved.length };
}
