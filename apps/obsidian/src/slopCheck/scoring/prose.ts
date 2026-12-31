import type { Lang } from "@/slopCheck/ui/patterns";

export interface Span {
  from: number;
  to: number;
}

export const overlaps = (a: Span, b: Span) => a.from < b.to && a.to > b.from;

export interface Line extends Span {
  text: string;
  block: number;
}

export interface Prose {
  text: string;
  offsets: number[];
  lines: Line[];
}

type BlockKind = "prose" | "list" | "callout";

const HAN = /\p{Script=Han}/u;
const HAN_ALL = /\p{Script=Han}/gu;
const WORD = /[A-Za-z][A-Za-z'’-]*/g;

export const hanCount = (s: string) => s.match(HAN_ALL)?.length ?? 0;
export const wordCount = (s: string) => s.match(WORD)?.length ?? 0;
export const textLang = (s: string): Lang => (hanCount(s) > s.length / 4 ? "zh" : "en");
export const UNIT: Record<Lang, number> = { en: 1500, zh: 500 };

const COMMON_ENGLISH =
  /\b(?:the|of|and|to|in|is|that|it|was|for|with|on|as|are|this|be|by|not|you|he|she|they|we|i|his|her|my|at|from|or|but|have|had)\b/gi;
const LETTER = /\p{L}/gu;
const OTHER_LETTER = /(?![\p{Script=Latin}\p{Script=Han}])\p{L}/gu;

export function isCovered(text: string): boolean {
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0;
  const letters = count(LETTER);
  if (letters < 300) return true;
  if (count(OTHER_LETTER) > 0.2 * letters) return false;
  return hanCount(text) > wordCount(text) || count(COMMON_ENGLISH) > 0.15 * wordCount(text);
}

const SKIPPED_BLOCKS = [
  /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?=\n|$)/g,
  /^(?:[ \t>]|(?:[-*+]|\d+[.)])[ \t])*(`{3,}(?!.*`)|~{3,}).*(?:\n(?![ \t>]*\1[`~]*[ \t]*$).*)*(?:\n.*)?/gm,
  /\$\$[\s\S]*?\$\$/g,
  /%%[\s\S]*?%%/g,
  /<!--[\s\S]*?-->/g,
  /<(pre|code|table)\b[\s\S]*?<\/\1>/gi,
  /^[^|\n]*\|.*\n(?=.*-)[ \t>|:-]+$(?:\n[^|\n]*\|.*)*/gm,
];

const SKIPPED_LINES =
  /^[ \t>]*(?:#{1,6}[ \t].*|(?:[-*_] *){3,}|\[\^[^\]]+\]:.*|\[[^\]]+\]: *\S+.*)$/gm;

// Many notes write their titles as a bold line. A bold line with a pause or a full stop in it is a sentence.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const BOLD_TITLES = /^[ \t>]*(\*\*|__)(?:(?!\1|[。！？…!?，；]|[.,;](?:\s|\1)).)+\1[ \t]*$/gm;

const SKIPPED_INLINE = [
  /!\[\[[^\]]*\]\]/g,
  /!\[[^\]]*\]\([^)]*\)/g,
  /(`+)(?!`)(?:(?!\n[ \t>]*\n)[\s\S])*?[^`]\1(?!`)/g,
  /\$(?=\S)[^$\n]*[^$\s]\$(?!\d)/g,
  /<\/?[A-Za-z][^>\n]*>/g,
  /\bhttps?:\/\/[^\s)\]）】，。]+/g,
  /\[\^[^\]]+\]/g,
  /(?:^|\s)#[\p{L}\p{N}_/-]+(?:\[话题\]#)?/gu,
  /\s\^[A-Za-z0-9-]+$/gm,
];

function isEmphasis(markdown: string, at: number): boolean {
  const before = markdown.slice(Math.max(at - 2, 0), at);
  const after = markdown.slice(at + 1, at + 3);
  const opens = !/[\p{L}\p{N}]$/u.test(before) && /^\S/.test(after);
  const closes = /\S$/.test(before) && !/^[\p{L}\p{N}]/u.test(after);
  return opens || closes;
}

function visible(markdown: string): Uint8Array {
  const keep = new Uint8Array(markdown.length).fill(1);
  const drop = (from: number, to: number) => keep.fill(0, from, to);
  const dropAll = (pattern: RegExp) => {
    for (const m of markdown.matchAll(pattern)) {
      const start = m.index + m[0].length - m[0].trimStart().length;
      if (keep[start]) drop(start, m.index + m[0].length);
    }
  };
  for (const p of SKIPPED_BLOCKS) dropAll(p);
  dropAll(SKIPPED_LINES);
  dropAll(BOLD_TITLES);
  for (const p of SKIPPED_INLINE) dropAll(p);
  for (const m of markdown.matchAll(/\[\[([^\]|\n]*)(\|)?([^\]\n]*)\]\]/g)) {
    const shown = m[2] ? m.index + 2 + m[1].length + 1 : m.index + 2;
    drop(m.index, shown);
    drop(m.index + m[0].length - 2, m.index + m[0].length);
  }
  for (const m of markdown.matchAll(/\[([^\][\n]*)\]\([^)\n]*\)/g)) {
    if (!keep[m.index]) continue;
    drop(m.index, m.index + 1);
    drop(m.index + 1 + m[1].length, m.index + m[0].length);
  }
  for (const m of markdown.matchAll(/\*\*|__|~~|==|[*_]/g)) {
    const end = m.index + m[0].length;
    if (m[0].length === 2 || isEmphasis(markdown, m.index)) drop(m.index, end);
  }
  return keep;
}

const ABBREVIATION =
  /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|e\.g|i\.e|cf|No|Fig|approx|Inc|Ltd|Co|U\.S|a\.m|p\.m)|\b[A-Z])\.$/;
const SHORT_FORM = /(?:Mrs?|Ms|Dr|St|vs|e\.g|i\.e|\s[A-Z])$/;

export const endsSentence = (text: string, stop: RegExpMatchArray): boolean =>
  !stop[0].startsWith(".") || !SHORT_FORM.test(text.slice(0, stop.index));

const CLOSERS = /[”’"'」』）)\]】》]/;

export function splitSentences(text: string): Span[] {
  const out: Span[] = [];
  let start = 0;
  const push = (end: number) => {
    let from = start;
    let to = end;
    while (from < to && /\s/.test(text[from])) from++;
    while (to > from && /\s/.test(text[to - 1])) to--;
    if (to > from) out.push({ from, to });
    start = end;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") {
      push(i + 1);
      continue;
    }
    if (!/[.!?。！？…]/.test(ch)) continue;
    let end = i + 1;
    while (end < text.length && /[.!?。！？…]/.test(text[end])) end++;
    while (end < text.length && CLOSERS.test(text[end])) end++;
    const next = text.slice(end).match(/^\s*(\S)?/)!;
    if (ch === "." || ch === "…") {
      const spaced = end >= text.length || /\s/.test(text[end]) || HAN.test(text[end]);
      const lower = next[1] !== undefined && /[a-z,;:]/.test(next[1]);
      if (!spaced || lower || (ch === "." && ABBREVIATION.test(text.slice(start, i + 1)))) {
        i = end - 1;
        continue;
      }
    } else if (next[1] !== undefined && /[a-z,，、；;:：]/.test(next[1])) {
      i = end - 1;
      continue;
    }
    push(end);
    i = end - 1;
  }
  push(text.length);
  return out;
}

const LIST_ITEM = /^(\s*(?:[-*+]|\d+[.)、]|[a-z][.)])\s+)(?:\[[ xX]\]\s+)?/;
const CODE_INDENT = 4;
const NESTING = /^(?:\s*(?:(?:[-*+]|\d+[.)])\s+)?>)+\s?/;
// A quote goes on in the lines below it, with or without their own ">", until a line that Obsidian shows outside of it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const ENDS_QUOTE = /^[ \t]*(?:$|#{1,6}[ \t]|(?:[-*_] *){3,}$|`{3}|~{3}|(?:[-*+]|\d+[.)])[ \t])/;

const columnsOf = (space: string) =>
  [...space].reduce((at, ch) => at + (ch === "\t" ? 4 - (at % 4) : 1), 0);

export function toProse(markdown: string): Prose {
  const keep = visible(markdown);
  const blocks: string[] = [];
  const offsets: number[] = [];
  const lines: Line[] = [];
  let open: { kind: BlockKind; start: number; body: string } | null = null;

  const close = () => {
    if (!open) return;
    const { start, body } = open;
    open = null;
    const block = blocks.push(body) - 1;
    for (const { from, to } of splitSentences(body)) {
      const sentence = body.slice(from, to);
      if (hanCount(sentence) + wordCount(sentence) === 0) continue;
      lines.push({
        from: start + from,
        to: start + to,
        text: sentence.replace(/\s+/g, " "),
        block,
      });
    }
    offsets.push(offsets[offsets.length - 1] ?? 0);
  };

  let lastDepth = 0;
  let calloutDepth = 0;
  let inQuote = false;
  let listIndent = 0;
  for (const line of markdown.matchAll(/[^\n]*(?:\n|$)/g)) {
    if (!line[0]) continue;
    const raw = line[0].replace(/\n$/, "");
    const nesting = raw.match(NESTING)?.[0] ?? "";
    const depth = nesting.split(">").length - 1;
    let skip = nesting.length;
    const content = raw.slice(skip);
    if (/^\s*[^\s>]/.test(nesting)) lastDepth = 0;
    calloutDepth = Math.min(calloutDepth, lastDepth, depth);
    const isCalloutTitle =
      depth > lastDepth && depth === calloutDepth + 1 && /^\[![^\]]+\]/.test(content);
    if (isCalloutTitle) calloutDepth = depth;
    inQuote = depth > calloutDepth || (inQuote && !isCalloutTitle && !ENDS_QUOTE.test(content));
    lastDepth = depth;
    if (isCalloutTitle || inQuote) {
      close();
      continue;
    }
    let kind: BlockKind = depth ? "callout" : "prose";
    if (!open && content.trim()) {
      const indent = columnsOf(content.match(/^[ \t]*/)![0]);
      // Text indented this far is a code block, which is never sent, unless the indent belongs to the list item above it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
      if (indent >= listIndent + CODE_INDENT) continue;
      listIndent = Math.min(listIndent, indent);
    }
    const item = content.match(LIST_ITEM);
    if (item) {
      listIndent = columnsOf(item[1]);
      skip += item[0].length;
      kind = "list";
    }
    let added = "";
    const at: number[] = [];
    for (let i = skip; i < raw.length; i++) {
      if (!keep[line.index + i]) continue;
      added += raw[i];
      at.push(line.index + i);
    }
    if (!added.trim()) {
      close();
      continue;
    }
    if (item || !open || open.kind !== kind) close();
    if (!open) open = { kind, start: offsets.length, body: "" };
    open.body += added + "\n";
    at.forEach((place) => offsets.push(place));
    offsets.push(line.index + raw.length);
  }
  close();
  return { text: blocks.map((body) => `${body}\n`).join(""), offsets, lines };
}

export const toSource = ({ offsets }: Prose, { from, to }: Span): Span => ({
  from: offsets[from],
  to: offsets[to - 1] + 1,
});
