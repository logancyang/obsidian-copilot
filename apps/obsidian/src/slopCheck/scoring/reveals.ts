import { endsSentence, hanCount, wordCount, type Span } from "@/slopCheck/scoring/prose";
import type { Lang } from "@/slopCheck/ui/patterns";

const CJK = "\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af";
const END = /[。！？!?…]+[”」』’）)"\]]*|\.+[”’)"\]]*(?=\s|$)/g;
const DASH = /\s*(?:——|—|--)\s*|\s+[–-]\s+/g;
const COLON = new RegExp(`：(?!\\d)|:(?=\\s|$|[${CJK}])`, "g");
const OPENS = /^\s*[“「"『‘《（([]/;
const QUOTED = /[“「"『]\s*$/;
const PAUSE = /[，；]|[,;](?=\s)/g;
const size = (s: string) => hanCount(s) + wordCount(s);
const LABEL: Record<Lang, number> = { zh: 6, en: 3 };
const SHORT: Record<Lang, number> = { zh: 12, en: 7 };

export interface Reveal extends Span {
  lands: boolean;
  buildup: number;
}

export function revealsOf(text: string, lang: Lang): Reveal[] {
  const found: Reveal[] = [];
  let base = 0;
  for (const line of text.split("\n")) {
    let at = 0;
    let first = true;
    const close = line.trimEnd().length;
    let before = -1;
    for (const end of line.matchAll(END)) {
      if (!endsSentence(line, end)) continue;
      const sentence = line.slice(at, end.index + end[0].length);
      const start = base + at;
      at = end.index + end[0].length;
      if (!size(sentence)) continue;
      const add = (m: RegExpMatchArray, isColon: boolean) => {
        const lead = sentence.slice(0, m.index);
        const payoff = sentence.slice(m.index! + m[0].length);
        const pauses = [...lead.matchAll(PAUSE)];
        if (!size(lead) || !size(payoff) || QUOTED.test(lead)) return;
        if (isColon && OPENS.test(payoff)) return;
        if (first && size(lead) <= LABEL[lang] && !pauses.length) return;
        const last = pauses.at(-1);
        const from = last ? last.index + 1 : 0;
        const begin =
          start + from + (lead.slice(from).length - lead.slice(from).trimStart().length);
        found.push({
          from: begin,
          buildup: last
            ? start + lead.length - lead.trimStart().length
            : before >= 0
              ? before
              : begin,
          to: start + m.index! + m[0].trimEnd().length,
          lands: !first && at >= close,
        });
      };
      const colons = [...sentence.matchAll(COLON)];
      const dashes = [...sentence.matchAll(DASH)];
      if (colons.length === 1) add(colons[0], true);
      if (dashes.length === 1) add(dashes[0], false);
      before =
        size(sentence) <= SHORT[lang] ? start + sentence.length - sentence.trimStart().length : -1;
      first = false;
    }
    base += line.length + 1;
  }
  return found.sort((a, b) => a.from - b.from);
}
