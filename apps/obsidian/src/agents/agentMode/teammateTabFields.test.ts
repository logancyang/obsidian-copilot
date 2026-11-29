import type { AgentChatMessage } from "@/agentMode/session/types";
import type { AgentMention } from "@/agents/agentMentions";
import { teammateTabFields } from "@/agents/agentMode/teammateTabFields";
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

function teammateChat(
  agentSlug: string | null,
  messages: readonly AgentChatMessage[]
): Pick<AgentSession, "agentSlug" | "store"> {
  return {
    agentSlug,
    store: { getDisplayMessages: () => messages },
  } as unknown as Pick<AgentSession, "agentSlug" | "store">;
}

describe("teammateTabFields", () => {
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
});
