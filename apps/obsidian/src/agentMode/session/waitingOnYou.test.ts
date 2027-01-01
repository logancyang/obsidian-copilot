import {
  isWaitingOnYouEnabled,
  judgeWaitingOnYou,
  type WaitingQuestionClient,
} from "./waitingOnYou";

const ISSUE_1187 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1187";

function client(score: number | undefined) {
  const broca = jest.fn<
    ReturnType<WaitingQuestionClient["broca"]>,
    Parameters<WaitingQuestionClient["broca"]>
  >(
    async (): Promise<Record<string, { noul: number }>> =>
      score === undefined ? {} : { waiting_on_user: { noul: score } }
  );
  return { broca };
}

describe("waitingOnYou", () => {
  describe("isWaitingOnYouEnabled()", () => {
    it("is on for a paid Copilot Plus user who turned the setting on", () => {
      expect(isWaitingOnYouEnabled({ flagChatsWaitingOnYou: true, isPaidUser: true })).toBe(true);
    });

    it("is off when the setting is off or the user does not pay", () => {
      expect(isWaitingOnYouEnabled({ flagChatsWaitingOnYou: false, isPaidUser: true })).toBe(false);
      expect(isWaitingOnYouEnabled({ flagChatsWaitingOnYou: true, isPaidUser: false })).toBe(false);
      expect(isWaitingOnYouEnabled({ flagChatsWaitingOnYou: true, isPaidUser: undefined })).toBe(
        false
      );
    });
  });

  describe("judgeWaitingOnYou()", () => {
    it("asks Jev one yes-or-no question about the reply and says it waits when Jev scores it 0.7 or more", async () => {
      const jev = client(0.92);

      await expect(
        judgeWaitingOnYou(jev, "The budget is $8k. Should I email Priya the numbers?")
      ).resolves.toBe(true);
      const [state, questions] = jev.broca.mock.calls[0];
      expect(state).toEqual({
        agent_last_message: "The budget is $8k. Should I email Priya the numbers?",
      });
      expect(Object.keys(questions)).toEqual(["waiting_on_user"]);
      expect(questions.waiting_on_user).toMatchObject({ type: "noul" });
    });

    it(`says a reply scored below 0.7 does not wait on the user (${ISSUE_1187})`, async () => {
      await expect(judgeWaitingOnYou(client(0.65), "The budget is now $8k.")).resolves.toBe(false);
      await expect(judgeWaitingOnYou(client(0.7), "Want me to file it?")).resolves.toBe(true);
    });

    it(`sends only the last 1,500 characters of a long reply, marked as cut (${ISSUE_1187})`, async () => {
      const jev = client(0.1);
      const reply = `${"Earlier findings. ".repeat(200)}Want me to open a PR?`;

      await judgeWaitingOnYou(jev, reply);

      const sent = String(jev.broca.mock.calls[0][0].agent_last_message);
      expect(sent.startsWith("…")).toBe(true);
      expect(Array.from(sent)).toHaveLength(1_501);
      expect(sent.endsWith("Want me to open a PR?")).toBe(true);
    });

    it("fails when Jev answers without a score", async () => {
      await expect(judgeWaitingOnYou(client(undefined), "Done.")).rejects.toThrow(
        "Jev answered without a score"
      );
    });
  });
});
