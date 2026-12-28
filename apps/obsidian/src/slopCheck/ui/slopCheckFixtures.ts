import type { SlopReading } from "@/slopCheck/ui/slopCheckState";

const at = (from: number, text: string) => ({ from, to: from + text.length });

function mark(
  pattern: SlopReading["marks"][number]["pattern"],
  strength: SlopReading["marks"][number]["strength"],
  from: number,
  text: string
): SlopReading["marks"][number] {
  const span = at(from, text);
  return { id: `${pattern}:${text}`, pattern, strength, ...span, pieces: [{ ...span, text }] };
}

export const SMELLY_READING: SlopReading = {
  lang: "en",
  score: 61,
  passages: [
    { from: 0, to: 420, sentences: 6, score: 22 },
    { from: 421, to: 900, sentences: 7, score: 74 },
    { from: 901, to: 1300, sentences: 6, score: 88 },
    { from: 1301, to: 1700, sentences: 6, score: 45 },
  ],
  marks: [
    mark("contrast", "strong", 430, "It isn’t a schedule change. It’s a new way of working."),
    mark("line", "medium", 910, "Small shifts create lasting momentum."),
    mark("contrast", "strong", 1000, "This was never about meetings. It was about trust."),
    mark("ending", "light", 1650, "And that is where the future begins."),
  ],
  patterns: [
    { pattern: "contrast", strength: "strong", marks: 2, points: 7.5 },
    { pattern: "line", strength: "medium", marks: 1, points: 3.3 },
    { pattern: "beat", strength: "strong", marks: 0, points: 2.1 },
    { pattern: "ending", strength: "light", marks: 1, points: 1.1 },
  ],
  dismissed: 1,
};

export const FRESH_READING: SlopReading = {
  lang: "en",
  score: 0,
  passages: [{ from: 0, to: 300, sentences: 5, score: 0 }],
  marks: [],
  patterns: [],
  dismissed: 0,
};
