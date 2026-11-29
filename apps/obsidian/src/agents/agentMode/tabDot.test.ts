import type { AgentSessionStatus } from "@/agentMode/session/AgentSession";
import type { AgentChatMessage } from "@/agentMode/session/types";
import type { AgentMention } from "@/agents/agentMentions";
import { overflowDot, tabDot, teammateTabFields, type TabDotTab } from "@/agents/agentMode/tabDot";
import type { AgentSession } from "@/agentMode/session/AgentSession";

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
}): TabDotTab {
  return { status, needsAttention, ...teammateTabFields(teammateChat(null, messages)) };
}

function teammateChat(
  agentSlug: string | null,
  messages: readonly AgentChatMessage[]
): Pick<AgentSession, "agentSlug" | "store"> {
  return {
    agentSlug,
    store: { getDisplayMessages: () => messages },
  } as unknown as Pick<AgentSession, "agentSlug" | "store">;
}

describe("tabDot", () => {
  describe("tabDot()", () => {
    it(`marks a chat that finished while the user was elsewhere green, including after relaying an asked agent's reply (${ISSUE})`, () => {
      expect(tabDot(chat({ status: "idle", needsAttention: true, messages: [] }))).toBe("done");
      expect(
        tabDot(chat({ status: "idle", needsAttention: true, messages: askedLeo("finished") }))
      ).toBe("done");
    });

    it.each(["question", "permission"] as const)(
      `marks a chat whose asked agent waits on a %s orange (${ISSUE})`,
      (status) => {
        expect(
          tabDot(chat({ status: "idle", needsAttention: true, messages: askedLeo(status) }))
        ).toBe("waiting");
      }
    );

    it(`marks a background chat orange while an agent it asked waits for the user's OK, though no turn ran in it, and not the chat on screen (${ISSUE})`, () => {
      const waiting = chat({
        status: "idle",
        needsAttention: false,
        messages: askedLeo("permission"),
      });

      expect(tabDot(waiting)).toBe("waiting");
      expect(tabDot(waiting, true)).toBeNull();
    });

    it(`marks a chat waiting on the user's permission orange (${ISSUE})`, () => {
      expect(
        tabDot(chat({ status: "awaiting_permission", needsAttention: true, messages: [] }))
      ).toBe("waiting");
    });

    it(`shows no dot while the chat responds, or once the user has seen it, apart from an error (${ISSUE})`, () => {
      expect(tabDot(chat({ status: "running", needsAttention: true, messages: [] }))).toBeNull();
      expect(
        tabDot(chat({ status: "idle", needsAttention: false, messages: askedLeo("question") }))
      ).toBeNull();
      expect(tabDot(chat({ status: "error", needsAttention: false, messages: [] }))).toBe("error");
    });
  });

  describe("teammateTabFields()", () => {
    it("names the chat's teammate and no waiting asked teammate for a chat that asked none", () => {
      expect(teammateTabFields(teammateChat("coco", []))).toEqual({
        agentSlug: "coco",
        askedAgentWaitsOn: null,
      });
    });

    it.each(["working", "finished", "stopped", "didnt_finish"] as const)(
      "reports no waiting asked teammate while the one it asked is %s",
      (status) => {
        expect(
          teammateTabFields(teammateChat(null, askedLeo(status))).askedAgentWaitsOn
        ).toBeNull();
      }
    );

    it(`reports a permission wait over a question wait when asked teammates wait on both, since only a permission wait dots a background chat the user has already seen (${ISSUE})`, () => {
      const both: AgentChatMessage[] = [...askedLeo("question"), ...askedLeo("permission")];

      expect(teammateTabFields(teammateChat(null, askedLeo("question"))).askedAgentWaitsOn).toBe(
        "question"
      );
      expect(teammateTabFields(teammateChat(null, both)).askedAgentWaitsOn).toBe("permission");
    });
  });

  describe("overflowDot()", () => {
    it(`puts the most urgent dot of the chats in the menu on its button: waiting, then done (${ISSUE})`, () => {
      expect(overflowDot([null, "done", "waiting", "error"])).toBe("waiting");
      expect(overflowDot(["error", "done"])).toBe("done");
      expect(overflowDot(["error"])).toBe("error");
      expect(overflowDot([null, null])).toBeNull();
    });
  });
});
