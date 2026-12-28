import { SlopCheckBar, type SlopCheckActions } from "@/slopCheck/ui/SlopCheckBar";
import { FRESH_READING, SMELLY_READING } from "@/slopCheck/ui/slopCheckFixtures";
import type { SlopCheckState, SlopReading } from "@/slopCheck/ui/slopCheckState";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";

const ready = (reading: SlopReading): SlopCheckState => ({
  kind: "ready",
  reading,
  recheck: "none",
});

function show(
  state: SlopCheckState,
  props: { currentMark?: number; startsExpanded?: boolean } = {}
) {
  const actions: jest.Mocked<SlopCheckActions> = {
    onStep: jest.fn(),
    onGoToPattern: jest.fn(),
    onGoToPassage: jest.fn(),
    onRestoreDismissed: jest.fn(),
    onRetry: jest.fn(),
    onOpenLicenseSettings: jest.fn(),
    onClose: jest.fn(),
  };
  const { container } = render(<SlopCheckBar state={state} {...props} {...actions} />);
  return { ...actions, container };
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("SlopCheckBar", () => {
  describe("SlopCheckBar()", () => {
    it("shows the score, how smelly it is and the number of marks", () => {
      const { container, onStep } = show(ready(SMELLY_READING));
      expect(container.textContent).toContain("Slop score61Smelly");
      expect(screen.getByText("4 marks")).toBeTruthy();
      press("Next mark");
      press("Previous mark");
      expect(onStep.mock.calls).toEqual([[1], [-1]]);
    });

    it("says which mark is open", () => {
      show(ready(SMELLY_READING), { currentMark: 1 });
      expect(screen.getByText("2 of 4")).toBeTruthy();
    });

    it("says there is nothing to mark in a fresh note", () => {
      show(ready(FRESH_READING));
      expect(screen.getByText("Nothing to mark")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Next mark" })).toBeNull();
    });

    it(`explains in the details that the score cannot tell who wrote the note (${ISSUE})`, () => {
      show(ready(SMELLY_READING));
      expect(screen.queryByText(/can’t tell who wrote the note/)).toBeNull();
      press("Details");
      expect(screen.getByText(/can’t tell who wrote the note/)).toBeTruthy();
    });

    it("leads from each pattern and passage to its marks", () => {
      const { onGoToPassage, onGoToPattern } = show(ready(SMELLY_READING), {
        startsExpanded: true,
      });
      press(/^Staged contrast\s*2 marks$/);
      expect(onGoToPattern).toHaveBeenCalledWith("contrast");
      press("Score 88");
      expect(onGoToPassage).toHaveBeenCalledWith(expect.objectContaining({ from: 901, to: 1300 }));
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Score 22" }).disabled).toBe(
        true
      );
    });

    it(`lists a pattern that counts in the score but is too faint to mark (${ISSUE})`, () => {
      show(ready(SMELLY_READING), { startsExpanded: true });
      const beat = screen.getByRole<HTMLButtonElement>("button", { name: /Forced beats/ });
      expect(beat.textContent).toContain("Too faint to mark");
      expect(beat.disabled).toBe(true);
    });

    it("keeps the strip of a book-length note to forty steps", () => {
      const passages = Array.from({ length: 500 }, (_, i) => ({
        from: i * 10,
        to: i * 10 + 9,
        sentences: 6,
        score: 50,
      }));
      show(ready({ ...SMELLY_READING, passages }), { startsExpanded: true });
      const strip = screen.getByRole("group", { name: /Where the smell is/ });
      expect(within(strip).getAllByRole("button").length).toBeLessThanOrEqual(40);
    });

    it("brings dismissed marks back", () => {
      const { onRestoreDismissed } = show(ready(SMELLY_READING), { startsExpanded: true });
      expect(screen.getByText("1 mark dismissed")).toBeTruthy();
      press("Show again");
      expect(onRestoreDismissed).toHaveBeenCalledTimes(1);
    });

    it.each<[SlopCheckState, string]>([
      [{ kind: "checking", checked: 0, sentences: 1 }, "Checking 1 sentence"],
      [{ kind: "checking", checked: 0, sentences: 24 }, "Checking 24 sentences"],
      [{ kind: "checking", checked: 160, sentences: 612 }, "Checked 160 of 612 sentences"],
      [{ kind: "nothingToCheck" }, "There’s nothing to check yet. Write a sentence or two first."],
      [
        { kind: "otherLanguage" },
        "The AI slop check reads English and Chinese, and this note is mostly in another language.",
      ],
      [
        { kind: "failed", failure: "unreachable" },
        "Brevilabs didn’t answer. Check your connection and try again.",
      ],
      [
        { kind: "failed", failure: "limit" },
        "You’ve reached this hour’s limit for checks. Try again later.",
      ],
    ])("says plainly what is going on: %j", (state, message) => {
      const { onClose } = show(state);
      expect(screen.getByText(message)).toBeTruthy();
      press("Close AI slop check");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("offers the license settings and another try when the license is refused", () => {
      const { onOpenLicenseSettings, onRetry } = show({ kind: "failed", failure: "license" });
      press("Open license settings");
      press("Try again");
      expect(onOpenLicenseSettings).toHaveBeenCalledTimes(1);
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("keeps the last score and says the latest changes are unchecked when a later check fails", () => {
      show({ kind: "ready", reading: SMELLY_READING, recheck: "unreachable" });
      expect(screen.getByRole("alert").textContent).toContain(
        "Your latest changes aren’t checked yet."
      );
      expect(screen.getByText("61")).toBeTruthy();
    });
  });
});
