import type { JevClient } from "@/slopCheck/jev";
import { SlopCheck } from "@/slopCheck/SlopCheck";
import { choiceOf, fakeJev } from "@/slopCheck/testing/fakeJev";
import { waitFor } from "@testing-library/react";
import type { SlopCheckState, SlopReading } from "@/slopCheck/ui/slopCheckState";

jest.mock("@/logger", () => ({ logWarn: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const NOTE = "The shop opens at nine. That is the point. Bring your card.";
type Answers = Awaited<ReturnType<JevClient["broca"]>>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function setUp() {
  const jev = fakeJev({ "That is the point.": "line", "It changes everything.": "weighty" });
  const check = new SlopCheck(jev);
  const seen: SlopCheckState[] = [];
  check.subscribe(() => seen.push(check.getState()));
  return { ...jev, check, seen };
}

const readingOf = (check: SlopCheck): SlopReading => {
  const state = check.getState();
  if (state.kind !== "ready") throw new Error(`The check is ${state.kind}`);
  return state.reading;
};

describe("SlopCheck", () => {
  describe("SlopCheck", () => {
    describe("read()", () => {
      it(`asks about the whole note in one request and then shows its marks (${ISSUE})`, async () => {
        const { check, asked, seen } = setUp();
        await check.read(NOTE);
        expect(asked()).toEqual([
          ["The shop opens at nine.", "That is the point.", "Bring your card."],
        ]);
        expect(seen[0]).toEqual({ kind: "checking", checked: 0, sentences: 3 });
        expect(readingOf(check).marks.map(({ pattern }) => pattern)).toEqual(["line"]);
      });

      it("asks only about the sentences that changed and keeps the old marks meanwhile", async () => {
        const { check, asked, seen } = setUp();
        await check.read(NOTE);
        seen.length = 0;
        await check.read(NOTE.replace("Bring your card.", "It changes everything."));
        expect(asked()[1]).toEqual(["It changes everything."]);
        expect(seen[0]).toMatchObject({ kind: "ready", recheck: "running" });
        expect(readingOf(check).marks).toHaveLength(2);
      });

      it("sends nothing when the text is unchanged or a sentence only moved", async () => {
        const { check, broca } = setUp();
        await check.read(NOTE);
        await check.read(NOTE);
        await check.read("Bring your card. The shop opens at nine. That is the point.");
        expect(broca).toHaveBeenCalledTimes(1);
        expect(readingOf(check).marks[0].from).toBe(41);
      });

      it(`waits for the answers already on their way when the same text is read twice, and shows them again (${ISSUE})`, async () => {
        const { check, broca, seen } = setUp();
        void check.read(NOTE);
        await check.read(NOTE);
        expect(broca).toHaveBeenCalledTimes(1);
        expect(readingOf(check).marks).toHaveLength(1);
        seen.length = 0;
        await check.read(NOTE);
        expect(seen).toEqual([check.getState()]);
      });

      it("splits a long note into requests of 80 sentences, asks four at a time and reports progress", async () => {
        const { answer, asked, broca, check, seen } = setUp();
        const waits = Array.from({ length: 6 }, () => deferred<void>());
        broca.mockImplementation(async (state, questions) => {
          await waits[broca.mock.calls.length - 1].promise;
          return answer(state, questions);
        });
        const note = Array.from({ length: 450 }, (_, i) => `The room holds ${i + 3} chairs.`);
        const reading = check.read(note.join(" "));
        await waitFor(() => expect(broca).toHaveBeenCalledTimes(4));
        waits.forEach(({ resolve }) => resolve());
        await reading;
        expect(asked().map((sentences) => sentences.length)).toEqual([80, 80, 80, 80, 80, 50]);
        expect(seen).toContainEqual({ kind: "checking", checked: 80, sentences: 450 });
        expect(check.getState().kind).toBe("ready");
      });

      it("drops the answer to an earlier text when the note changed while waiting", async () => {
        const { check, broca } = setUp();
        const slow = deferred<Answers>();
        broca.mockReturnValueOnce(slow.promise);
        const first = check.read("That is the point.");
        await check.read("The shop opens at nine.");
        slow.resolve({ L1: choiceOf({ plain: 0, line: 1 }) });
        await first;
        expect(readingOf(check).marks).toEqual([]);
      });

      it("sends nothing for an empty note or one in another language", async () => {
        const { check, broca } = setUp();
        await check.read("# Only a heading");
        expect(check.getState()).toEqual({ kind: "nothingToCheck" });
        await check.read(
          "Die Besprechung wurde auf Donnerstag verschoben, weil der Raum frei ist. ".repeat(6)
        );
        expect(check.getState()).toEqual({ kind: "otherLanguage" });
        expect(broca).not.toHaveBeenCalled();
      });

      it("reports a failed first check, and keeps the last marks when a later one fails", async () => {
        const { check, broca } = setUp();
        broca.mockRejectedValueOnce(new Error("offline"));
        await check.read(NOTE);
        expect(check.getState()).toEqual({ kind: "failed", failure: "unreachable" });
        await check.retry();
        broca.mockRejectedValueOnce(new Error("offline"));
        await check.read(`${NOTE} It changes everything.`);
        expect(check.getState()).toMatchObject({ kind: "ready", recheck: "unreachable" });
        expect(readingOf(check).marks).toHaveLength(1);
      });
    });

    describe("retry()", () => {
      it("asks only for the answers that are still missing", async () => {
        const { check, broca, asked } = setUp();
        await check.read(NOTE);
        broca.mockRejectedValueOnce(new Error("offline"));
        await check.read(`${NOTE} It changes everything.`);
        await check.retry();
        expect(asked().at(-1)).toEqual(["It changes everything."]);
        expect(readingOf(check).marks).toHaveLength(2);
      });
    });

    describe("scoredMarkdown", () => {
      it(`stays the text the marks were made from until a changed note has its answers (${ISSUE})`, async () => {
        const { check, broca } = setUp();
        await check.read(NOTE);
        expect(check.scoredMarkdown).toBe(NOTE);
        const slow = deferred<Answers>();
        broca.mockReturnValueOnce(slow.promise);
        const edited = `${NOTE} It changes everything.`;
        const reading = check.read(edited);
        expect(check.scoredMarkdown).toBe(NOTE);
        slow.resolve({ L4: choiceOf({ plain: 0, weighty: 1 }) });
        await reading;
        expect(check.scoredMarkdown).toBe(edited);
      });
    });

    describe("readOrRetry()", () => {
      it(`asks again after a failure, though the text is the same (${ISSUE})`, async () => {
        const { check, broca } = setUp();
        broca.mockRejectedValueOnce(new Error("offline"));
        await check.readOrRetry(NOTE);
        expect(check.getState().kind).toBe("failed");
        await check.readOrRetry(NOTE);
        expect(readingOf(check).marks).toHaveLength(1);
        await check.readOrRetry(NOTE);
        expect(broca).toHaveBeenCalledTimes(2);
      });
    });

    describe("dismiss()", () => {
      it("takes the mark away without a request and remembers it when the note changes", async () => {
        const { check, broca } = setUp();
        await check.read(NOTE);
        check.dismiss(readingOf(check).marks[0]);
        expect(readingOf(check)).toMatchObject({ marks: [], dismissed: 1 });
        expect(broca).toHaveBeenCalledTimes(1);
        await check.read(`${NOTE} The projector stays in the reading room until the end of June.`);
        expect(readingOf(check).marks).toEqual([]);
      });

      it(`keeps saying that the last recheck failed, so Try again stays within reach (${ISSUE})`, async () => {
        const { check, broca } = setUp();
        await check.read(NOTE);
        broca.mockRejectedValueOnce(new Error("offline"));
        await check.read(`${NOTE} It changes everything.`);
        check.dismiss(readingOf(check).marks[0]);
        expect(check.getState()).toMatchObject({ recheck: "unreachable", reading: { marks: [] } });
        expect(check.scoredMarkdown).toBe(NOTE);
        check.restoreDismissed();
        expect(check.getState()).toMatchObject({
          recheck: "unreachable",
          reading: { dismissed: 0 },
        });
        expect(readingOf(check).marks).toHaveLength(1);
        await check.retry();
        expect(check.getState()).toMatchObject({ recheck: "none" });
        expect(readingOf(check).marks).toHaveLength(2);
      });

      it(`keeps showing that a recheck is running (${ISSUE})`, async () => {
        const { check, broca } = setUp();
        await check.read(NOTE);
        const slow = deferred<Answers>();
        broca.mockReturnValueOnce(slow.promise);
        const reading = check.read(`${NOTE} It changes everything.`);
        check.dismiss(readingOf(check).marks[0]);
        expect(check.getState()).toMatchObject({ recheck: "running", reading: { dismissed: 1 } });
        slow.resolve({ L4: choiceOf({ plain: 0, weighty: 1 }) });
        await reading;
        expect(check.getState()).toMatchObject({ recheck: "none", reading: { dismissed: 1 } });
        expect(readingOf(check).marks.map(({ pattern }) => pattern)).toEqual(["weighty"]);
      });
    });

    describe("restoreDismissed()", () => {
      it("brings the dismissed marks back", async () => {
        const { check } = setUp();
        await check.read(NOTE);
        const { score } = readingOf(check);
        check.dismiss(readingOf(check).marks[0]);
        check.restoreDismissed();
        expect(readingOf(check)).toMatchObject({ score, dismissed: 0 });
      });
    });

    describe("stop()", () => {
      it("ignores an answer that arrives after the check was closed and reads again when reopened", async () => {
        const { check, broca } = setUp();
        const slow = deferred<Answers>();
        broca.mockReturnValueOnce(slow.promise);
        const reading = check.read(NOTE);
        check.stop();
        const plain = choiceOf({ plain: 1 });
        slow.resolve({ L1: plain, L2: plain, L3: plain });
        await reading;
        expect(check.getState().kind).toBe("checking");
        await check.read(NOTE);
        expect(check.getState().kind).toBe("ready");
      });
    });

    describe("subscribe()", () => {
      it("stops telling a listener that left", async () => {
        const { check } = setUp();
        const listener = jest.fn();
        check.subscribe(listener)();
        await check.read(NOTE);
        expect(listener).not.toHaveBeenCalled();
      });
    });
  });
});
