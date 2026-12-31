import { SlopCheckPanel, type SlopCheckPanelActions } from "@/slopCheck/ui/SlopCheckPanel";
import { FRESH_READING, SMELLY_READING } from "@/slopCheck/ui/slopCheckFixtures";
import type { SlopCheckState, SlopPanel, SlopReading } from "@/slopCheck/ui/slopCheckState";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";

const ready = (reading: SlopReading): SlopCheckState => ({
  kind: "ready",
  reading,
  recheck: "none",
});

function show(panel: SlopPanel) {
  const actions: jest.Mocked<SlopCheckPanelActions> = {
    onCheck: jest.fn(),
    onStop: jest.fn(),
    onToggleMark: jest.fn(),
    onDismiss: jest.fn(),
    onRestoreDismissed: jest.fn(),
    onRetry: jest.fn(),
    onOpenLicenseSettings: jest.fn(),
  };
  const { container } = render(<SlopCheckPanel panel={panel} {...actions} />);
  return { ...actions, container };
}

const showNote = (state: SlopCheckState, openedId?: string) =>
  show({ kind: "open", note: "Meeting", state, openedId });

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("SlopCheckPanel", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = jest.fn();
  });

  describe("SlopCheckPanel()", () => {
    it("asks for a note when none is open", () => {
      show({ kind: "noNote" });
      expect(screen.getByText("Open a note to check it for AI slop.")).toBeTruthy();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it(`names both companies that receive the text beside the button that sends it (${ISSUE})`, () => {
      const { container, onCheck } = show({ kind: "start" });
      expect(container.textContent).toContain(
        "sends this note’s sentences to Brevilabs, which passes them on to TypeSafe AI"
      );
      expect(
        screen.getByRole("link", { name: "Learn what gets shared" }).getAttribute("href")
      ).toBe("https://docs.obsidiancopilot.com/ai-slop-check/#what-gets-shared");
      press("Check this note");
      expect(onCheck).toHaveBeenCalledTimes(1);
    });

    it(`says how long a book-length note is before checking it (${ISSUE})`, () => {
      const { onCheck } = show({ kind: "start", longNote: 12_480 });
      expect(screen.getByRole("status").textContent).toContain("12,480 sentences");
      press("Check the whole note");
      expect(onCheck).toHaveBeenCalledTimes(1);
    });

    it("shows the note's score, how smelly it is and every mark with its pattern", () => {
      const { container, onStop } = showNote(ready(SMELLY_READING));
      expect(container.textContent).toContain("61SmellySlop score");
      const rows = within(screen.getByRole("list", { name: "4 marks" })).getAllByRole("button");
      expect(rows.map((row) => row.textContent)).toEqual([
        "It isn’t a schedule change. It’s a new way of working.Staged contrast",
        "Small shifts create lasting momentum.The line built to be quoted",
        "This was never about meetings. It was about trust.Staged contrast",
        "And that is where the future begins.The uplifting last line",
      ]);
      press("Stop checking this note");
      expect(onStop).toHaveBeenCalledTimes(1);
    });

    it("opens a mark from its row and explains the open one, with its fix and a way to dismiss it", () => {
      const [mark, next] = SMELLY_READING.marks;
      const { onDismiss, onToggleMark } = showNote(ready(SMELLY_READING), mark.id);
      const [open] = screen.getAllByRole("listitem");
      expect(within(open).getByRole("button", { expanded: true })).toBeTruthy();
      expect(open.textContent).toContain("Knocks down one idea");
      expect(open.textContent).toContain("Try this: Say what it is");
      press("Dismiss");
      expect(onDismiss).toHaveBeenCalledWith(mark);
      press(/Small shifts/);
      expect(onToggleMark).toHaveBeenCalledWith(next);
    });

    it("says there is nothing to mark in a fresh note", () => {
      showNote(ready(FRESH_READING));
      expect(screen.getByText("Nothing to mark")).toBeTruthy();
      expect(screen.queryByRole("list")).toBeNull();
    });

    it(`says what the score can't tell and which patterns are too faint to mark (${ISSUE})`, () => {
      const { container } = showNote(ready(SMELLY_READING));
      expect(container.textContent).toContain("It can’t tell who wrote the note");
      expect(container.textContent).toContain("In the score, but too faint to mark: Forced beats");
    });

    it("brings dismissed marks back", () => {
      const { onRestoreDismissed } = showNote(ready(SMELLY_READING));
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
      showNote(state);
      expect(screen.getByText(message)).toBeTruthy();
    });

    it("offers the license settings and another try when the license is refused", () => {
      const { onOpenLicenseSettings, onRetry } = showNote({ kind: "failed", failure: "license" });
      press("Open license settings");
      press("Try again");
      expect(onOpenLicenseSettings).toHaveBeenCalledTimes(1);
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("keeps the last score and says the latest changes are unchecked when a later check fails", () => {
      showNote({ kind: "ready", reading: SMELLY_READING, recheck: "unreachable" });
      expect(screen.getByRole("alert").textContent).toContain(
        "Your latest changes aren’t checked yet."
      );
      expect(screen.getByText("61")).toBeTruthy();
    });
  });
});
