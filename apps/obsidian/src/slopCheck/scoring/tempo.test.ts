import { tempoOf } from "@/slopCheck/scoring/tempo";
import type { Lang } from "@/slopCheck/ui/patterns";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";

const piecesIn = (text: string, lang: Lang) =>
  tempoOf(text, lang).runs.map(({ pieces }) => pieces.map(({ from, to }) => text.slice(from, to)));
const beatIn = (text: string, lang: Lang) => {
  const { sentences } = tempoOf(text, lang);
  return sentences.reduce((sum, { forced }) => sum + forced, 0) / sentences.length;
};

const DRUMMING =
  "Clear agenda, clear owners, clear outcomes. No noise, no drift. One team, one goal.";
const PLAIN =
  "I timed the last six meetings and they ran 52 minutes on average. About 20 of those went to people reading their status out loud, which everyone could have read before coming in. So now status goes in the shared note by Wednesday evening, and we keep the hour for the two or three things we can't settle in writing. If you can't make it, tell Dana. She has the room booked until the end of June and will move it again if the building needs it back. Nobody has asked for the old slot so far.";

describe("tempo", () => {
  describe("tempoOf()", () => {
    it("marks each short piece of a forced beat, in English and Chinese", () => {
      expect(piecesIn(DRUMMING, "en")).toEqual([
        [
          "Clear agenda",
          "clear owners",
          "clear outcomes",
          "No noise",
          "no drift",
          "One team",
          "one goal",
        ],
      ]);
      expect(
        piecesIn("不拖延，不内耗，不将就。更清晰，更专注。一个团队，一个目标。", "zh")
      ).toEqual([["不拖延", "不内耗", "不将就", "更清晰", "更专注", "一个团队", "一个目标"]]);
    });

    it("counts a beat in full where it is marked", () => {
      expect(beatIn(DRUMMING, "en")).toBe(1);
    });

    it(`marks the drumming sentences and not the plain ones after them (${ISSUE})`, () => {
      const [marked] = piecesIn(`${DRUMMING} ${DRUMMING} ${PLAIN}`, "en");
      expect(marked).toHaveLength(14);
      expect(marked).not.toContain(
        "I timed the last six meetings and they ran 52 minutes on average"
      );
    });

    it("judges a beat over six sentences, so three short ones inside plain writing are not forced", () => {
      expect(piecesIn(`${PLAIN} ${DRUMMING} ${PLAIN}`, "en")).toEqual([]);
    });

    it(`marks nothing in even sentences of ordinary length and counts them at half or less (${ISSUE})`, () => {
      const even =
        "We moved the weekly meeting from Monday to Thursday morning this spring. Dana can join from Lisbon without getting up at five now. The room on the second floor is free until noon on Thursdays. Everyone brings the numbers they need for the budget that week.";
      expect(piecesIn(even, "en")).toEqual([]);
      expect(beatIn(even, "en")).toBeLessThanOrEqual(0.5);
    });

    it("hears no beat in fewer than three sentences", () => {
      expect(tempoOf("天很冷。我回家了。", "zh")).toEqual({ sentences: [], runs: [] });
    });

    it("does not take the stop after a title for the end of a piece", () => {
      const text = "Mr. Lee came. Ms. Ray left. Dr. Fox slept.";
      expect(piecesIn(text, "en")).toEqual([["Mr. Lee came", "Ms. Ray left", "Dr. Fox slept"]]);
    });
  });
});
