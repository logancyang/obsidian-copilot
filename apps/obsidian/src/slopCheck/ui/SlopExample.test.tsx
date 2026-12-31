import { toProse } from "@/slopCheck/scoring/prose";
import { scoreNote, type FoundPattern } from "@/slopCheck/scoring/scoreNote";
import { SlopExample } from "@/slopCheck/ui/SlopExample";
import { render, screen } from "@testing-library/react";
import React from "react";

const FOUND: Record<string, FoundPattern> = {
  "It isn’t a schedule change.": "contrast",
  "It’s a new way of working.": "contrast",
};

describe("SlopExample", () => {
  describe("SlopExample()", () => {
    it("marks what the check marks in this paragraph and explains that pattern", () => {
      render(<SlopExample />);
      const example = screen.getByRole("figure");
      const reading = scoreNote({
        prose: toProse(example.querySelector("p")!.textContent!),
        answerTo: (sentence) => ({ pattern: FOUND[sentence] ?? null, sure: 1 }),
        dismissed: new Set(),
      });
      expect(reading.marks.map(({ pattern }) => pattern)).toEqual(["contrast"]);
      expect(example.textContent).toContain("Staged contrast");
      expect(
        [...example.querySelectorAll<HTMLElement>(".copilot-slop-mark")].map(
          ({ dataset }) => dataset.strength
        )
      ).toEqual(reading.marks.map(({ strength }) => strength));
    });
  });
});
