import { toProse } from "@/slopCheck/scoring/prose";
import { scoreNote, type FoundPattern } from "@/slopCheck/scoring/scoreNote";
import { SlopExample } from "@/slopCheck/ui/SlopExample";
import { render, screen } from "@testing-library/react";
import React from "react";

const FOUND: Record<string, FoundPattern> = {
  "It isn’t a schedule change.": "contrast",
  "It’s a new way of working.": "contrast",
  "Small shifts create lasting momentum.": "line",
};

describe("SlopExample", () => {
  describe("SlopExample()", () => {
    it("shows the score and marks the check gives this paragraph", () => {
      render(<SlopExample />);
      const example = screen.getByRole("figure");
      const reading = scoreNote({
        prose: toProse(example.querySelector("p")!.textContent!),
        answerTo: (sentence) => ({ pattern: FOUND[sentence] ?? null, sure: 1 }),
        dismissed: new Set(),
      });
      expect(example.textContent).toContain(`Slop score${reading.score}`);
      expect(
        [...example.querySelectorAll<HTMLElement>(".copilot-slop-mark")].map(
          ({ dataset }) => dataset.strength
        )
      ).toEqual(reading.marks.map(({ strength }) => strength));
    });
  });
});
