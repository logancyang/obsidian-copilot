import { toProse } from "@/slopCheck/scoring/prose";
import { scoreNote, type FoundPattern } from "@/slopCheck/scoring/scoreNote";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const NONE: ReadonlySet<string> = new Set();

function read(
  markdown: string,
  found: Record<string, FoundPattern> = {},
  { sure = 1, dismissed = NONE } = {}
) {
  const reading = scoreNote({
    prose: toProse(markdown),
    answerTo: (sentence) => ({ pattern: found[sentence] ?? null, sure }),
    dismissed,
  });
  return {
    ...reading,
    marked: reading.marks.map(({ pattern, pieces }) => [
      pattern,
      ...pieces.map(({ from, to }) => markdown.slice(from, to)),
    ]),
  };
}

const PLAIN =
  "The library closes at six on Friday. Bring your card if you want to borrow the projector, because the desk can't look you up without it. Parking is free.";
const LATER =
  "The late bus stops outside at ten past six. On the nights when the choir practises upstairs you can hear them from the reading room, which some people like and others complain about. Ask for Dana.";
const CONTRAST = "Rest isn't a prize. It's maintenance.";
const FOUND: Record<string, FoundPattern> = {
  "Rest isn't a prize.": "contrast",
  "It's maintenance.": "contrast",
};
const DRUMMING =
  "Clear agenda, clear owners, clear outcomes. No noise, no drift. One team, one goal.";

describe("scoreNote", () => {
  describe("scoreNote()", () => {
    it("gives plain writing a score near 0 and no marks", () => {
      const reading = read(PLAIN);
      expect(reading.score).toBeLessThanOrEqual(5);
      expect(reading.marks).toEqual([]);
    });

    it("marks a found sentence where it stands in the Markdown", () => {
      const reading = read("# Notes\n\nThe shop opens at nine. That is the **point**.", {
        "That is the point.": "line",
      });
      expect(reading.marked).toEqual([["line", "That is the **point"]]);
      expect(reading.marks[0]).toMatchObject({ strength: "medium" });
      expect(reading.marks[0].pieces[0].text).toBe("That is the point");
    });

    it("joins two neighbouring sentences with the same pattern into one mark", () => {
      expect(read(`${CONTRAST} The shop opens at nine.`, FOUND).marked).toEqual([
        ["contrast", "Rest isn't a prize. It's maintenance"],
      ]);
    });

    it("keeps sentences in different paragraphs apart", () => {
      expect(read("Rest isn't a prize.\n\nIt's maintenance.", FOUND).marked).toHaveLength(2);
    });

    it(`ends a mark before the full stop so neighbouring Chinese marks stay apart (${ISSUE})`, () => {
      const reading = read("微小的改变带来力量。说实话没人怀念过去。", {
        "微小的改变带来力量。": "line",
        "说实话没人怀念过去。": "candour",
      });
      expect(reading.lang).toBe("zh");
      expect(reading.marked).toEqual([
        ["line", "微小的改变带来力量"],
        ["candour", "说实话没人怀念过去"],
      ]);
    });

    it("scores a half-sure find lower than a sure one", () => {
      expect(read(CONTRAST, FOUND, { sure: 0.5 }).score).toBeLessThan(read(CONTRAST, FOUND).score);
    });

    it(`leaves the first colon or dash that holds back the point in a passage free (${ISSUE})`, () => {
      const one = "我跑了三年。那一刻突然明白：我是在打理软件。后来就不跑了。";
      const two = `${one}\n\n我又试了一个办法：每天只写一页。写完就睡了。`;
      const reveals = (text: string) =>
        read(text).marked.filter(([pattern]) => pattern === "punch").length;
      expect(reveals(one)).toBe(0);
      expect(reveals(two)).toBe(2);
    });

    it("draws a beat as one line per piece and names it in the list of patterns", () => {
      const reading = read(DRUMMING);
      expect(reading.marked).toEqual([
        [
          "beat",
          "Clear agenda",
          "clear owners",
          "clear outcomes",
          "No noise",
          "no drift",
          "One team",
          "one goal",
        ],
      ]);
      expect(reading.patterns).toMatchObject([{ pattern: "beat", strength: "strong", marks: 1 }]);
    });

    it(`counts a beat without marking it when other marks leave fewer than three pieces (${ISSUE})`, () => {
      const reading = read("Clear agenda, clear owners. No noise, no drift. One goal.", {
        "Clear agenda, clear owners.": "threes",
        "No noise, no drift.": "line",
      });
      expect(reading.marked.map(([pattern]) => pattern)).toEqual(["threes", "line"]);
      expect(reading.patterns.find(({ pattern }) => pattern === "beat")).toMatchObject({
        marks: 0,
      });
    });

    it("sorts the patterns by how much they add to the score", () => {
      const { patterns } = read(`${PLAIN} ${CONTRAST} ${LATER} That is the point.`, {
        ...FOUND,
        "That is the point.": "line",
      });
      const points = patterns.map((share) => share.points);
      expect(patterns[0].pattern).toBe("contrast");
      expect(points).toEqual([...points].sort((a, b) => b - a));
    });

    it(`does not score a long note higher because it is long (${ISSUE})`, () => {
      const text = `${CONTRAST} ${PLAIN}`;
      const short = read(text, FOUND);
      const long = read(Array.from({ length: 20 }, () => text).join("\n\n"), FOUND);
      expect(long.passages.length).toBeGreaterThan(10);
      expect(Math.abs(long.score - short.score)).toBeLessThanOrEqual(10);
    });

    it("scores each passage by what stands in it", () => {
      const { passages } = read(`${PLAIN} ${LATER}\n\n${CONTRAST} ${CONTRAST} ${CONTRAST}`, FOUND);
      expect(passages).toHaveLength(2);
      expect(passages[0].score).toBeLessThanOrEqual(10);
      expect(passages[1].score).toBeGreaterThan(30);
    });

    it(`tells the same sentence in two places apart, so each can be opened and dismissed (${ISSUE})`, () => {
      const text = "That is the point. The shop opens at nine. That is the point.";
      const found: Record<string, FoundPattern> = { "That is the point.": "line" };
      const [first, second] = read(text, found).marks;
      expect(first.id).not.toBe(second.id);
      const { marks } = read(text, found, { dismissed: new Set([first.id]) });
      expect(marks.map(({ id }) => id)).toEqual([second.id]);
    });

    it(`does not bring up a beat on words whose mark was dismissed (${ISSUE})`, () => {
      const text = "The shop opens at nine. That is the point. Bring your card.";
      const found: Record<string, FoundPattern> = { "That is the point.": "line" };
      const [line] = read(text, found).marks;
      expect(read(text, found, { dismissed: new Set([line.id]) }).marks).toEqual([]);
    });

    it.each([
      ["a found sentence", `${CONTRAST} ${PLAIN}`],
      ["a beat", DRUMMING],
    ])("takes %s out of the marks and the score once it is dismissed", (_name, text) => {
      const before = read(text, FOUND);
      const after = read(text, FOUND, { dismissed: new Set([before.marks[0].id]) });
      expect(after.marks).toHaveLength(before.marks.length - 1);
      expect(after.score).toBeLessThan(before.score);
      expect(after.dismissed).toBe(1);
    });
  });
});
