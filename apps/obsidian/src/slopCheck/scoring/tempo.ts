import { endsSentence, overlaps, type Span } from "@/slopCheck/scoring/prose";
import model from "@/slopCheck/scoring/tempoModel.json";
import type { Lang } from "@/slopCheck/ui/patterns";

const CJK = "\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af";
// The model's numbers were fitted on pieces cut this way, so this stays apart from splitSentences.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const CUT = new RegExp(
  `——|—|--|\\s[–-]\\s|[，；：](?!\\d)|[,;:](?=\\s|$|[${CJK}])|[。！？!?…]+[”」』’）)"\\]]*|\\.+[”’)"\\]]*(?=\\s|$)`,
  "g"
);
const WORD = new RegExp(
  `[${CJK}]|(?:(?![${CJK}])\\p{L})+(?:['’-](?:(?![${CJK}])\\p{L})+)*|\\p{Nd}+(?:[.,:]\\p{Nd}+)*`,
  "gu"
);
const ENDS = /^[。.！？!?…]/;
const MIN_SENTENCES = 3;
export const PIECES_IN_A_BEAT = 3;
const ALIKE_RATIO = 1.5;
// Marking the tightest tenth of people's passages put a mark on a fifth to a third of the sentences people wrote; the tightest twentieth roughly halves that.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const FORCED_ABOVE = 0.95;
const COUNTS_ABOVE = 0.8;
// An even rhythm without a run of short pieces is felt but can't be pointed at. Counted in full it scored people's plain notes high with nothing to fix; left out, the score told slop from people's writing much worse.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const WITHOUT_A_MARK = 0.5;

interface Piece extends Span {
  size: number;
}

interface Bar extends Span {
  pieces: Piece[];
}

interface BeatSentence extends Bar {
  forced: number;
}

export interface BeatRun extends Span {
  pieces: readonly Span[];
}

export interface Tempo {
  sentences: ReadonlyArray<Span & { forced: number }>;
  runs: readonly BeatRun[];
}

const NO_TEMPO: Tempo = Object.freeze({ sentences: [], runs: [] });

const size = (text: string) => text.match(WORD)?.length ?? 0;

function barsOf(text: string): Bar[] {
  const bars: Bar[] = [];
  let at = 0;
  for (const paragraph of text.split("\n")) {
    const base = at;
    at += paragraph.length + 1;
    if (!/[。！？.!?…]/.test(paragraph) && size(paragraph) < 30) continue;
    let pieces: Piece[] = [];
    let from = 0;
    let to = 0;
    const close = () => {
      if (pieces.length) bars.push({ pieces, from: pieces[0].from, to: base + to });
      pieces = [];
    };
    const cuts = [...paragraph.matchAll(CUT)].filter((cut) => endsSentence(paragraph, cut));
    for (const cut of [...cuts, null]) {
      const start = cut ? cut.index : paragraph.length;
      const end = cut ? start + cut[0].length : start;
      const body = paragraph.slice(from, start);
      const words = size(body);
      if (words) {
        const lead = body.length - body.trimStart().length;
        pieces.push({
          size: words,
          from: base + from + lead,
          to: base + from + body.trimEnd().length,
        });
        to = end;
      }
      const mark = cut?.[0].trim() ?? "";
      if (!mark || ENDS.test(mark)) close();
      from = end;
    }
    close();
  }
  return bars;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const spread = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
const jump = (xs: number[]) =>
  xs.length > 1 ? mean(xs.slice(1).map((x, i) => Math.abs(x - xs[i]))) : 0.7;

function evenness(bars: Bar[], lang: Lang): number {
  const usual = model.lang[lang];
  const sizes = bars.map(({ pieces }) => pieces.map((p) => Math.log(p.size / usual.piece)));
  const all = sizes.flat();
  const whole = bars.map(({ pieces }) =>
    Math.log(pieces.reduce((n, p) => n + p.size, 0) / usual.sentence)
  );
  const counts = bars.map(({ pieces }) => pieces.length);
  const inside = sizes.flatMap((s) => s.slice(1).map((x, i) => Math.abs(x - s[i])));
  const shape = [
    mean(all),
    spread(all),
    jump(all),
    inside.length ? mean(inside) : 0.7,
    mean(all.map((x) => (x > 0.7 ? 1 : 0))),
    mean(whole),
    spread(whole),
    jump(whole),
    mean(counts),
    spread(counts),
  ];
  return shape.reduce(
    (sum, x, i) => sum + (model.weight[i] * (x - model.mean[i])) / model.spread[i],
    model.base
  );
}

function sharesOfPeopleWithLooserBeat(bars: Bar[], lang: Lang): number[] {
  const width = Math.min(model.window, bars.length);
  const people = model.lang[lang].people.filter(({ sentences }) => sentences <= width).at(-1)!.at;
  const windows = bars
    .slice(width - 1)
    .map((_, start) => evenness(bars.slice(start, start + width), lang));
  return bars.map((_, i) => {
    const tightest = Math.max(...windows.slice(Math.max(i - width + 1, 0), i + 1));
    return people.filter((beat) => beat < tightest).length / people.length;
  });
}

const soundsAlike = (a: Piece, b: Piece) =>
  Math.abs(a.size - b.size) <= 1 ||
  Math.max(a.size, b.size) / Math.min(a.size, b.size) <= ALIKE_RATIO;

function runsOf(sentences: readonly BeatSentence[], lang: Lang): BeatRun[] {
  const longest = model.lang[lang].piece;
  const runs: BeatRun[] = [];
  let pieces: Piece[] = [];
  const close = () => {
    if (pieces.length >= PIECES_IN_A_BEAT) {
      runs.push({ from: pieces[0].from, to: pieces.at(-1)!.to, pieces });
    }
    pieces = [];
  };
  for (const { forced, pieces: inSentence } of sentences) {
    for (const piece of inSentence) {
      const beats = forced === 1 && piece.size <= longest;
      if (!beats || (pieces.length > 0 && !soundsAlike(pieces.at(-1)!, piece))) close();
      if (beats) pieces.push(piece);
    }
  }
  close();
  return runs;
}

export function tempoOf(text: string, lang: Lang): Tempo {
  const bars = barsOf(text);
  if (bars.length < MIN_SENTENCES) return NO_TEMPO;
  const shares = sharesOfPeopleWithLooserBeat(bars, lang);
  const sentences = bars.map((bar, i) => ({
    ...bar,
    forced: Math.min(Math.max((shares[i] - COUNTS_ABOVE) / (FORCED_ABOVE - COUNTS_ABOVE), 0), 1),
  }));
  const runs = runsOf(sentences, lang);
  const isMarked = (sentence: Span) => runs.some((run) => overlaps(run, sentence));
  return {
    runs,
    sentences: sentences.map((sentence) =>
      isMarked(sentence) ? sentence : { ...sentence, forced: sentence.forced * WITHOUT_A_MARK }
    ),
  };
}
