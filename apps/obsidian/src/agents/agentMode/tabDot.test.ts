import type { AgentSessionStatus } from "@/agentMode/session/AgentSession";
import type { AgentChatMessage } from "@/agentMode/session/types";
import type { AgentMention } from "@/agents/agentMentions";
import { tabDot, type TabDotChat } from "@/agents/agentMode/tabDot";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/948";

function askedLeo(status: AgentMention["status"]): AgentChatMessage[] {
  return [
    {
      id: "asked",
      sender: "user",
      timestamp: null,
      isVisible: true,
      message: "@Leo reconcile October",
      agentMentions: [{ id: "run", agent: "leo", name: "Leo", status, startedAt: 0 }],
    },
  ];
}

function chat({
  status,
  needsAttention,
  messages,
}: {
  status: AgentSessionStatus;
  needsAttention: boolean;
  messages: readonly AgentChatMessage[];
}): TabDotChat {
  return {
    getStatus: () => status,
    getNeedsAttention: () => needsAttention,
    store: { getDisplayMessages: () => messages },
  } as unknown as TabDotChat;
}

describe("tabDot", () => {
  describe("tabDot()", () => {
    it(`dots a chat that finished while the user was elsewhere, including after relaying an asked agent's reply (${ISSUE})`, () => {
      expect(tabDot(chat({ status: "idle", needsAttention: true, messages: [] }))).toBe(true);
      expect(
        tabDot(chat({ status: "idle", needsAttention: true, messages: askedLeo("finished") }))
      ).toBe(true);
    });

    it(`dots a chat waiting on the user's permission, or whose asked agent waits on a question or permission (${ISSUE})`, () => {
      expect(
        tabDot(chat({ status: "awaiting_permission", needsAttention: true, messages: [] }))
      ).toBe(true);
      expect(
        tabDot(chat({ status: "idle", needsAttention: true, messages: askedLeo("question") }))
      ).toBe(true);
    });

    it(`dots a background chat while an agent it asked waits for the user's OK, though no turn ran in it, and not the chat on screen (${ISSUE})`, () => {
      const waiting = chat({
        status: "idle",
        needsAttention: false,
        messages: askedLeo("permission"),
      });

      expect(tabDot(waiting)).toBe(true);
      expect(tabDot(waiting, true)).toBe(false);
    });

    it(`shows no dot while the chat responds, or once the user has seen it, apart from a failed turn (${ISSUE})`, () => {
      expect(tabDot(chat({ status: "running", needsAttention: true, messages: [] }))).toBe(false);
      expect(
        tabDot(chat({ status: "idle", needsAttention: false, messages: askedLeo("question") }))
      ).toBe(false);
      expect(tabDot(chat({ status: "error", needsAttention: false, messages: [] }))).toBe(true);
    });
  });
});
