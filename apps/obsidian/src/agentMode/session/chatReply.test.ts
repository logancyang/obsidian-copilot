import { AI_SENDER, USER_SENDER } from "@/constants";
import {
  lastReplyClosingText,
  summarizeLastMessage,
  summarizeTurnEnd,
  type TurnEndSession,
} from "./chatReply";
import type { AgentChatMessage, AgentMessagePart } from "./types";

const ISSUE_1059 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1059";
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const VAULT = "/Users/sam/Notes";

const VAULT_FILES: Record<string, { path: string; extension: string }> = {
  "budget.png": { path: "Attachments/budget.png", extension: "png" },
  "Attachments/chart.JPG": { path: "Attachments/chart.JPG", extension: "JPG" },
  "Launch plan": { path: "Projects/Launch plan.md", extension: "md" },
  "Attachments/launch chart.png": { path: "Attachments/launch chart.png", extension: "png" },
};
const resolveImage = (linkpath: string) => VAULT_FILES[linkpath] ?? null;

function message(sender: string, text: string, parts?: AgentMessagePart[]): AgentChatMessage {
  return {
    id: `${sender}-${text.length}`,
    sender,
    timestamp: null,
    isVisible: true,
    message: text,
    parts,
  };
}

function session(overrides: Partial<TurnEndSession> & { messages?: AgentChatMessage[] } = {}) {
  const { messages = [], ...rest } = overrides;
  return {
    getStatus: () => "idle",
    getPendingToolPermissions: () => [],
    getPendingAskUserQuestions: () => [],
    hasPendingPlanPermission: () => false,
    getCurrentPlan: () => null,
    getLastTurnError: () => null,
    store: { getDisplayMessages: () => messages },
    ...rest,
  } as TurnEndSession;
}

describe("chatReply", () => {
  describe("lastReplyClosingText()", () => {
    it("returns the full closing text of the last reply, after its tool calls", () => {
      const closing = "Budget updated to $8k. Should I also email Priya the new numbers?";
      const messages = [
        message(USER_SENDER, "Update the budget"),
        message(AI_SENDER, "Reading the note.\n\n" + closing, [
          { kind: "text", text: "Reading the note." },
          { kind: "text", text: closing },
        ]),
      ];

      expect(lastReplyClosingText(messages)).toBe(closing);
    });

    it("returns nothing when the chat has no reply yet", () => {
      expect(lastReplyClosingText([message(USER_SENDER, "Update the budget")])).toBe("");
    });
  });

  describe("summarizeLastMessage()", () => {
    const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1060";
    const first = message(USER_SENDER, "Check **May**.");
    const answer = message(AI_SENDER, "May is ready.");
    const followUp = message(USER_SENDER, "What about [[June]]?");
    const stopped = { ...message(AI_SENDER, " "), turnStopReason: "cancelled" as const };

    it(`previews a user-only chat and a follow-up even after an empty Stop (${issue})`, () => {
      expect(summarizeLastMessage([first], resolveImage).text).toBe("Check May.");
      expect(summarizeLastMessage([first, answer, followUp, stopped], resolveImage).text).toBe(
        "What about June?"
      );
    });

    it(`keeps a partial answer and its images after Stop (${issue})`, () => {
      const partial = { ...stopped, message: "June: ![[budget.png]]" };
      expect(summarizeLastMessage([followUp, partial], resolveImage)).toEqual({
        kind: "reply",
        text: "June:",
        images: ["Attachments/budget.png"],
      });
    });

    it(`does not reach past a user attachment to a previous answer or expose hidden text (${issue})`, () => {
      const attachment = { ...followUp, message: "", content: [{ type: "image_url" }] };
      expect(
        summarizeLastMessage([answer, attachment, { ...answer, isVisible: false }], resolveImage)
          .text
      ).toBe("");
    });
  });

  describe("summarizeTurnEnd()", () => {
    it(`summarizes a finished reply by its closing text without image markup, and the images the reply shows (${ISSUE_1059})`, () => {
      const closing =
        "\n\nThe budget is $8k.\n\n![[budget.png]]\n![chart](Attachments/chart.JPG)\nSee the cover: ![](https://example.com/cover.webp)";
      const finished = session({
        messages: [
          message(USER_SENDER, "What is the launch budget?"),
          message(AI_SENDER, `Let me check the budget.${closing}`, [
            { kind: "text", text: "Let me check the budget." },
            { kind: "tool_call", id: "t1", title: "Read Budget.md", status: "completed" },
            { kind: "text", text: closing },
          ]),
        ],
      });

      expect(summarizeTurnEnd(finished, resolveImage, VAULT)).toEqual({
        kind: "reply",
        text: "The budget is $8k. See the cover:",
        images: [
          "Attachments/budget.png",
          "Attachments/chart.JPG",
          "https://example.com/cover.webp",
        ],
      });
    });

    it(`summarizes a reply written in Markdown as plain prose that keeps the words of its links and code (${ISSUE_1059})`, () => {
      const finished = session({
        messages: [
          message(
            AI_SENDER,
            [
              "## Launch **budget**",
              "",
              "> The *final* number is `$8k`, per __finance__ and ~~old~~ ==new== plans.",
              "",
              "- See [the plan](https://example.com/plan) and [[Launch plan|our plan]].",
              "2. Check [[Budget]] in snake_case_names.",
              "- [x] Done",
              "```bash",
              "echo hi",
              "```",
            ].join("\n")
          ),
        ],
      });

      expect(summarizeTurnEnd(finished, resolveImage, VAULT).text).toBe(
        "Launch budget The final number is $8k, per finance and old new plans. See the plan and our plan. Check Budget in snake_case_names. Done echo hi"
      );
    });

    it(`keeps a long reply's first 300 characters and marks the cut with an ellipsis (${ISSUE_1059})`, () => {
      const sentence = "The budget is $8k. ";
      const finished = session({
        messages: [message(AI_SENDER, `**${sentence.repeat(20)}**`)],
      });

      expect(summarizeTurnEnd(finished, resolveImage, VAULT).text).toBe(
        `${sentence.repeat(20).slice(0, 300).trimEnd()}…`
      );
    });

    it(`keeps a whole image destination written in angle brackets or with parentheses (${ISSUE_1059})`, () => {
      const finished = session({
        messages: [
          message(
            AI_SENDER,
            'Charts:\n![launch](<Attachments/launch chart.png> "Launch")\n![](https://example.com/chart(1).png)'
          ),
        ],
      });

      expect(summarizeTurnEnd(finished, resolveImage, VAULT)).toEqual({
        kind: "reply",
        text: "Charts:",
        images: ["Attachments/launch chart.png", "https://example.com/chart(1).png"],
      });
    });

    it(`leaves out embedded notes, links it cannot find in the vault and inline image data (${ISSUE_1059})`, () => {
      const finished = session({
        messages: [
          message(
            AI_SENDER,
            "![[Launch plan]]\n![[gone.png]]\n![](data:image/png;base64,AAAA)\n![[budget.png|200]]"
          ),
        ],
      });

      expect(summarizeTurnEnd(finished, resolveImage, VAULT).images).toEqual([
        "Attachments/budget.png",
      ]);
    });

    it(`summarizes a turn waiting on a permission by the request the agent made (${ISSUE_1059})`, () => {
      const waiting = session({
        getStatus: () => "awaiting_permission",
        getPendingToolPermissions: () => [
          {
            sessionId: "s1",
            toolCall: { toolCallId: "t1", title: "Run echo hi" },
            options: [],
          },
        ],
        messages: [message(AI_SENDER, "I'll run it. ![[budget.png]]")],
      });

      expect(summarizeTurnEnd(waiting, resolveImage, VAULT)).toEqual({
        kind: "waiting",
        text: "Run echo hi",
        images: [],
      });
    });

    it(`names a file the agent asks to change by its path in the vault, with macOS or Windows paths, and keeps a path outside the vault as the agent reported it (${ISSUE_1134})`, () => {
      const asking = (path: string) =>
        session({
          getStatus: () => "awaiting_permission",
          getPendingToolPermissions: () => [
            {
              sessionId: "s1",
              toolCall: {
                toolCallId: "t1",
                title: `Write ${path}`,
                rawInput: { file_path: path, content: "The fall release ships on the 21st." },
              },
              options: [],
            },
          ],
        });

      expect(
        summarizeTurnEnd(asking(`${VAULT}/Launch/Announcement.md`), resolveImage, VAULT).text
      ).toBe("Write Launch/Announcement.md");
      expect(summarizeTurnEnd(asking("/tmp/scratch.md"), resolveImage, VAULT).text).toBe(
        "Write /tmp/scratch.md"
      );
      expect(
        summarizeTurnEnd(asking("C:\\Notes\\Launch\\Announcement.md"), resolveImage, "C:\\Notes")
          .text
      ).toBe("Write Launch/Announcement.md");
      expect(
        summarizeTurnEnd(asking("D:\\Scratch\\notes.md"), resolveImage, "C:\\Notes").text
      ).toBe("Write D:\\Scratch\\notes.md");
    });

    it(`summarizes a turn waiting on a question, or on a plan, by what the agent asks (${ISSUE_1059})`, () => {
      const question = session({
        getStatus: () => "awaiting_permission",
        getPendingAskUserQuestions: () => [
          {
            sessionId: "s1",
            requestId: "q1",
            questions: [{ question: "Which launch date?", options: [] }],
          },
        ],
      });
      const plan = session({
        getStatus: () => "awaiting_permission",
        hasPendingPlanPermission: () => true,
        getCurrentPlan: () => ({
          id: "p1",
          revision: 1,
          body: "1. Draft",
          title: "Launch checklist",
          permissionGated: true,
          decision: "pending",
        }),
      });

      expect(summarizeTurnEnd(question, resolveImage, VAULT).text).toBe("Which launch date?");
      expect(summarizeTurnEnd(plan, resolveImage, VAULT).text).toBe("Launch checklist");
    });

    it(`summarizes a failed turn by its error as reported (${ISSUE_1059})`, () => {
      const failed = session({
        getStatus: () => "error",
        getLastTurnError: () => "Error: 429 Rate limit reached",
        messages: [message(AI_SENDER, "Partial\n\n**Error:** Error: 429 Rate limit reached")],
      });

      expect(summarizeTurnEnd(failed, resolveImage, VAULT)).toEqual({
        kind: "failed",
        text: "Error: 429 Rate limit reached",
        images: [],
      });
    });

    it(`summarizes a reply with no text as empty (${ISSUE_1059})`, () => {
      expect(summarizeTurnEnd(session(), resolveImage, VAULT)).toEqual({
        kind: "reply",
        text: "",
        images: [],
      });
    });
  });
});
