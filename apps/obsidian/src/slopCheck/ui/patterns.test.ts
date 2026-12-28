import {
  AI_PATTERNS,
  patternName,
  smellOf,
  strengthOf,
  type PatternKey,
} from "@/slopCheck/ui/patterns";

describe("patterns", () => {
  describe("strengthOf()", () => {
    it("ranks a forced beat strong in both languages", () => {
      expect(strengthOf("beat", "en")).toBe("strong");
      expect(strengthOf("beat", "zh")).toBe("strong");
    });

    it("draws the least costly patterns as light", () => {
      expect(strengthOf("tail", "en")).toBe("light");
      expect(strengthOf("transition", "zh")).toBe("light");
    });
  });

  describe("smellOf()", () => {
    it("has a word for every score from 0 to 100", () => {
      expect(smellOf(0)).toBe("Fresh");
      expect(smellOf(100)).not.toBe(smellOf(0));
      for (let score = 0; score <= 100; score++) expect(smellOf(score)).toBeTruthy();
    });
  });

  describe("patternName()", () => {
    it("adds the Chinese name for a Chinese note only", () => {
      expect(patternName("contrast", "en")).toBe(AI_PATTERNS.contrast.name);
      expect(patternName("contrast", "zh")).toMatch(/\p{Script=Han}/u);
    });
  });

  describe("AI_PATTERNS", () => {
    it("tells the writer what each pattern is and what to do about it", () => {
      for (const key of Object.keys(AI_PATTERNS) as PatternKey[]) {
        const { chineseName, fix, meaning, name } = AI_PATTERNS[key];
        for (const text of [chineseName, fix, meaning, name]) expect(text).toBeTruthy();
      }
    });
  });
});
