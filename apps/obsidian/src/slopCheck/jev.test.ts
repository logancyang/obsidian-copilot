import { MissingPlusLicenseError } from "@/error";
import { askJev, failureOf, SENTENCES_PER_REQUEST } from "@/slopCheck/jev";
import { choiceOf, fakeJev } from "@/slopCheck/testing/fakeJev";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const SENTENCES = ["The shop opens at nine.", "That is the point.", "Bring your card."];

describe("jev", () => {
  describe("askJev()", () => {
    it(`sends every sentence for context and one multiple-choice question per asked sentence, all in one call (${ISSUE})`, async () => {
      const jev = fakeJev({ "That is the point.": "line" });
      const answers = await askJev(jev, SENTENCES, [1, 2]);
      expect(answers).toEqual([
        { pattern: "line", sure: 1 },
        { pattern: null, sure: 0 },
      ]);
      expect(jev.broca).toHaveBeenCalledTimes(1);
      const [state, questions] = jev.broca.mock.calls[0];
      expect(state).toEqual({ lines: { L1: SENTENCES[0], L2: SENTENCES[1], L3: SENTENCES[2] } });
      expect(Object.keys(questions)).toEqual(["L2", "L3"]);
      expect(questions.L2).toMatchObject({
        type: "choice",
        instructions: "What does the writer do in `lines.L2`?",
      });
      expect(Object.keys(questions.L2.criteria)).toHaveLength(14);
    });

    it("names the likeliest pattern once Jev is at least 85% sure the sentence is not plain", async () => {
      const jev = fakeJev({});
      jev.broca.mockResolvedValue({
        L1: choiceOf({ plain: 0.1, line: 0.3, contrast: 0.6 }),
        L2: choiceOf({ plain: 0.2, contrast: 0.8 }),
      });
      const [found, unsure] = await askJev(jev, SENTENCES, [0, 1]);
      expect(found).toEqual({ pattern: "contrast", sure: 0.9 });
      expect(unsure.pattern).toBeNull();
    });

    it("fails when Jev leaves a sentence out, so a broken answer never looks like clean text", async () => {
      const jev = fakeJev({});
      jev.broca.mockResolvedValue({ L1: choiceOf({ plain: 1 }) });
      await expect(askJev(jev, SENTENCES, [0, 1])).rejects.toThrow();
    });

    it("gives up after 15 seconds without an answer", async () => {
      const jev = fakeJev({});
      jev.broca.mockReturnValue(new Promise(() => {}));
      jest.useFakeTimers();
      const failed = expect(askJev(jev, SENTENCES, [0])).rejects.toThrow();
      await jest.advanceTimersByTimeAsync(15_000);
      jest.useRealTimers();
      await failed;
    });

    it(`keeps a full request of long Chinese sentences under the 256 KB Brevilabs accepts (${ISSUE})`, async () => {
      const jev = fakeJev({});
      const sentences = Array.from({ length: SENTENCES_PER_REQUEST }, () => "这".repeat(200));
      await askJev(jev, sentences, [...sentences.keys()]);
      const [state, questions] = jev.broca.mock.calls[0];
      const bytes = new TextEncoder().encode(JSON.stringify({ state, questions })).length;
      expect(bytes).toBeLessThan(256 * 1024);
    });
  });

  describe("failureOf()", () => {
    const refused = (code: string) => Object.assign(new Error("refused"), { name: code });

    it("tells a missing or refused license and a used-up limit apart", () => {
      expect(failureOf(new MissingPlusLicenseError())).toBe("license");
      expect(failureOf(refused("FORBIDDEN"))).toBe("license");
      expect(failureOf(refused("RATE_LIMIT_EXCEEDED"))).toBe("limit");
    });

    it(`does not blame the license or the limit for an outage at the company that runs Jev (${ISSUE})`, () => {
      expect(failureOf(refused("EXTERNAL_API_ERROR"))).toBe("unreachable");
      expect(failureOf(new Error("offline"))).toBe("unreachable");
    });
  });
});
