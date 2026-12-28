import { toProse } from "@/slopCheck/scoring/prose";
import { scoreNote, type FoundPattern } from "@/slopCheck/scoring/scoreNote";
import {
  createReadSlopMarksTool,
  type CheckedNote,
  type CheckedNotes,
} from "@/slopCheck/slopMarksTool";
import type { SlopCheckState } from "@/slopCheck/ui/slopCheckState";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const NOTE = [
  "# Thursday",
  "",
  "The shop opens at nine. It isn't a **schedule** change. It's a new way of working.",
  "",
  "Bring your card. That is the point.",
].join("\n");
const FOUND: Record<string, FoundPattern> = {
  "It isn't a schedule change.": "contrast",
  "It's a new way of working.": "contrast",
  "That is the point.": "line",
};

function checked(markdown = NOTE, found = FOUND): CheckedNote {
  const reading = scoreNote({
    prose: toProse(markdown),
    answerTo: (sentence) => ({ pattern: found[sentence] ?? null, sure: 1 }),
    dismissed: new Set(),
  });
  return { path: "Meeting.md", markdown, state: { kind: "ready", reading, recheck: "none" } };
}

function setUp(note: CheckedNote | null, checkedPaths: readonly string[] = []) {
  const notes: jest.Mocked<CheckedNotes> = {
    readChecked: jest.fn().mockResolvedValue(note),
    checkedPaths: jest.fn(() => checkedPaths),
  };
  const { call, definition } = createReadSlopMarksTool(notes);
  const read = async (args: unknown = {}) => (await call(args, null)).text;
  return { definition, notes, read };
}

const readData = async (note: CheckedNote, args?: unknown) =>
  JSON.parse(await setUp(note).read(args)) as Record<string, unknown> & {
    marks: Array<{ line: number; text: string; type: string }>;
  };

describe("slopMarksTool", () => {
  describe("createReadSlopMarksTool()", () => {
    it(`gives the agent the score and every marked sentence word for word, with its line, type and advice (${ISSUE})`, async () => {
      const note = checked();
      const data = await readData(note);
      expect(data).toMatchObject({
        note: "Meeting.md",
        marks_in_note: 2,
        marks: [
          {
            line: 3,
            text: "It isn't a **schedule** change. It's a new way of working.",
            type: "contrast",
            strength: "strong",
          },
          { line: 5, text: "That is the point.", type: "line", strength: "medium" },
        ],
        types: {
          contrast: {
            name: "Staged contrast",
            smell: 10,
            try: "Say what it is, and cut the half about what it isn’t.",
          },
          line: { name: "The line built to be quoted", smell: 6.7 },
        },
        marks_dismissed_by_user: 0,
      });
      expect(note.state).toMatchObject({ reading: { score: data.slop_score } });
      for (const { text } of data.marks) expect(NOTE).toContain(text);
      expect(data).not.toHaveProperty("read_the_rest_with_skip");
    });

    it("says which mark the user has open, so they can ask about that one", async () => {
      const note = checked();
      if (note.state.kind !== "ready") throw new Error("The note has no marks");
      const data = await readData({ ...note, openedId: note.state.reading.marks[1].id });
      expect(data.marks.map((mark) => "opened_by_user" in mark)).toEqual([false, true]);
    });

    it("reads the note the agent names, or the one in the panel", async () => {
      const { notes, read } = setUp(checked());
      await read({ path: "Notes/Other.md" });
      await read();
      expect(notes.readChecked.mock.calls).toEqual([["Notes/Other.md"], [undefined]]);
    });

    it(`hands over a long list of marks in parts that agents don't cut (${ISSUE})`, async () => {
      const markdown = Array.from(
        { length: 900 },
        () => "That is the point. We met at nine because the room was taken until then."
      );
      const note = checked(markdown.join("\n\n"));
      const lines: number[] = [];
      let skip: unknown = 0;
      while (typeof skip === "number") {
        const text = await setUp(note).read({ skip });
        expect(new Blob([text]).size).toBeLessThan(40_000);
        const data = JSON.parse(text) as Awaited<ReturnType<typeof readData>>;
        lines.push(...data.marks.map(({ line }) => line));
        skip = data.read_the_rest_with_skip;
      }
      expect(lines).toEqual(markdown.map((_, i) => 2 * i + 1));
    });

    it(`gives the start and the last line of a mark that runs through a whole note (${ISSUE})`, async () => {
      const markdown = Array.from({ length: 900 }, () => "Clear agenda. Clear goals.").join("\n\n");
      const data = await readData(checked(markdown));
      expect(data.marks).toEqual([
        {
          line: 1,
          last_line: 1799,
          text: markdown.slice(0, 2000),
          text_continues_in_note: true,
          type: "beat",
          strength: "strong",
        },
      ]);
    });

    it(`sends the agent to the user when the check isn't on, because only they turn it on (${ISSUE})`, async () => {
      const text = await setUp(null, ["Plans.md", "Draft.md"]).read({ path: "Meeting.md" });
      expect(text).toContain("only the user can turn it on");
      expect(text).toContain("It is on for: Plans.md, Draft.md");
      expect(await setUp(null).read()).not.toContain("It is on for");
    });

    it.each<[SlopCheckState, string]>([
      [{ kind: "nothingToCheck" }, "no sentences to check"],
      [{ kind: "otherLanguage" }, "mostly in another language"],
      [{ kind: "checking", checked: 0, sentences: 3 }, "Call this tool again"],
      [{ kind: "failed", failure: "limit" }, "this hour’s limit"],
      [{ ...checked().state, recheck: "running" } as SlopCheckState, "Call this tool again"],
      [{ ...checked().state, recheck: "unreachable" } as SlopCheckState, "Brevilabs didn’t answer"],
    ])("explains why there are no marks to give: %#", async (state, message) => {
      expect(await setUp({ ...checked(), state }).read()).toContain(message);
    });

    it(`runs without asking the user, since it changes nothing (${ISSUE})`, () => {
      expect(setUp(null).definition.annotations?.readOnlyHint).toBe(true);
    });
  });
});
