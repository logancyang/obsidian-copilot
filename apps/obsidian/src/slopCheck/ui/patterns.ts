export type Lang = "en" | "zh";

export type PatternKey =
  | "beat"
  | "contrast"
  | "punch"
  | "turn"
  | "line"
  | "weighty"
  | "candour"
  | "setup"
  | "comfort"
  | "threes"
  | "image"
  | "depth"
  | "ending"
  | "transition"
  | "tail";

export type Strength = "strong" | "medium" | "light";

export interface AiPattern {
  name: string;
  chineseName: string;
  meaning: string;
  fix: string;
  points: Record<Lang, number>;
}

export const AI_PATTERNS: Readonly<Record<PatternKey, AiPattern>> = Object.freeze({
  beat: {
    name: "Forced beats",
    chineseName: "短句碎拍",
    meaning:
      "Sentence after sentence is cut into short pieces of about the same length. Each line under the text is one piece.",
    fix: "Join two of the pieces, or let one sentence run long.",
    points: { en: 10, zh: 10 },
  },
  contrast: {
    name: "Staged contrast",
    chineseName: "不是X，而是Y",
    meaning: "Knocks down one idea to make the main point look bigger.",
    fix: "Say what it is, and cut the half about what it isn’t.",
    points: { en: 10, zh: 10 },
  },
  punch: {
    name: "Colon or dash as a drum roll",
    chineseName: "冒号、破折号卖关子",
    meaning: "Leads up to something and holds it back until after the colon or dash.",
    fix: "Write it as one plain sentence without the pause.",
    points: { en: 9, zh: 9 },
  },
  turn: {
    name: "Staged change of mind",
    chineseName: "顿悟式反转",
    meaning: "Acts out a late discovery, so a common opinion sounds hard won.",
    fix: "State the opinion, and skip the story of how it arrived.",
    points: { en: 7, zh: 7 },
  },
  line: {
    name: "The line built to be quoted",
    chineseName: "金句",
    meaning: "A tidy general truth, or a short line that says something matters.",
    fix: "Cut it, or put a detail from your own experience in its place.",
    points: { en: 6.7, zh: 6 },
  },
  weighty: {
    name: "Heavy words for light things",
    chineseName: "辞藻堆砌",
    meaning: "Grand or famous AI words that make a plain remark sound important.",
    fix: "Use the words you would say out loud.",
    points: { en: 7.5, zh: 4.4 },
  },
  candour: {
    name: "Performed honesty",
    chineseName: "说点真话",
    meaning: "Announces that what follows is honest or uncomfortable.",
    fix: "Cut the announcement and say the thing.",
    points: { en: 5.8, zh: 5.8 },
  },
  setup: {
    name: "Announcing the point",
    chineseName: "先说结论",
    meaning: "Says a point is coming before making it, or asks a question only to answer it.",
    fix: "Start with the point itself.",
    points: { en: 4.2, zh: 5.6 },
  },
  comfort: {
    name: "Unasked comfort",
    chineseName: "稳稳地接住你",
    meaning: "Soothes the reader when nobody asked for it.",
    fix: "Cut it, and go on with what the reader came for.",
    points: { en: 4.4, zh: 4.4 },
  },
  threes: {
    name: "Lists of three by reflex",
    chineseName: "排比",
    meaning: "Matching items lined up when the content doesn’t need the list.",
    fix: "Keep the one that matters most.",
    points: { en: 4.2, zh: 4.4 },
  },
  image: {
    name: "Comparisons that don’t fit",
    chineseName: "硬凑的比喻",
    meaning: "A picture that adds nothing, or falls apart once you try to see it.",
    fix: "Describe the thing itself.",
    points: { en: 2.2, zh: 4.4 },
  },
  depth: {
    name: "Claimed depth",
    chineseName: "本质上、底层逻辑",
    meaning: "Says it has reached the essence without showing any.",
    fix: "Give the reason, or cut the claim.",
    points: { en: 2.2, zh: 2.2 },
  },
  ending: {
    name: "The uplifting last line",
    chineseName: "结尾升华",
    meaning: "Closes on hope or a lesson that the text didn’t earn.",
    fix: "Stop at your last point.",
    points: { en: 2.2, zh: 1.1 },
  },
  transition: {
    name: "Empty connector",
    chineseName: "总的来说",
    meaning: "A stock link that carries no meaning.",
    fix: "Cut it. The next sentence usually stands without it.",
    points: { en: 1.1, zh: 1.1 },
  },
  tail: {
    name: "Meaning tacked on",
    chineseName: "句尾强行升值",
    meaning: "A last clause that explains why the fact matters.",
    fix: "End the sentence at the fact.",
    points: { en: 0.8, zh: 0.8 },
  },
});

export function strengthOf(pattern: PatternKey, lang: Lang): Strength {
  const points = AI_PATTERNS[pattern].points[lang];
  if (points >= 7) return "strong";
  return points >= 4 ? "medium" : "light";
}

const SMELLS = [
  { from: 75, label: "Strong smell" },
  { from: 50, label: "Smelly" },
  { from: 25, label: "Slightly smelly" },
  { from: 0, label: "Fresh" },
] as const;

export function smellOf(score: number): (typeof SMELLS)[number]["label"] {
  return SMELLS.find(({ from }) => score >= from)!.label;
}

export function patternName(pattern: PatternKey, lang: Lang): string {
  const { name, chineseName } = AI_PATTERNS[pattern];
  return lang === "zh" ? `${name} ${chineseName}` : name;
}
