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
  marks: [
    mark("contrast", "strong", 430, "It isn’t a schedule change. It’s a new way of working."),
    mark("line", "medium", 910, "Small shifts create lasting momentum."),
    mark("contrast", "strong", 1000, "This was never about meetings. It was about trust."),
    mark("ending", "light", 1650, "And that is where the future begins."),
  ],
  unmarked: ["beat"],
  dismissed: 1,
};

export const FRESH_READING: SlopReading = {
  lang: "en",
  score: 0,
  marks: [],
  unmarked: [],
  dismissed: 0,
};
