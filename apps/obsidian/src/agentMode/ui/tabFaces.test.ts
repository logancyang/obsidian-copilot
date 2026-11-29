import type { LiveChatTab } from "@/agentMode/session/types";
import { AGENT_TAB_FACE, agentTabDot, overflowDot } from "@/agentMode/ui/tabFaces";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/948";

function tab(fields: Partial<LiveChatTab>): LiveChatTab {
  return {
    liveChatId: "chat",
    backendId: "claude",
    projectId: "__global__",
    status: "idle",
    label: null,
    needsAttention: false,
    agentSlug: null,
    askedAgentWaitsOn: null,
    ...fields,
  };
}

describe("tabFaces", () => {
  describe("agentTabDot()", () => {
    it(`marks a chat that finished while the user was elsewhere green and one waiting on the user's permission orange (${ISSUE})`, () => {
      expect(agentTabDot(tab({ needsAttention: true }))).toBe("done");
      expect(agentTabDot(tab({ status: "awaiting_permission", needsAttention: true }))).toBe(
        "waiting"
      );
    });

    it(`shows no dot while the chat responds, or once the user has seen it, apart from an error (${ISSUE})`, () => {
      expect(agentTabDot(tab({ status: "running", needsAttention: true }))).toBeNull();
      expect(agentTabDot(tab({ needsAttention: false }))).toBeNull();
      expect(agentTabDot(tab({ status: "error", needsAttention: false }))).toBe("error");
    });

    it("reads no feature field, so a chat whose asked teammate waits still shows the agent's own dot", () => {
      expect(agentTabDot(tab({ needsAttention: true, askedAgentWaitsOn: "question" }))).toBe(
        "done"
      );
      expect(agentTabDot(tab({ askedAgentWaitsOn: "permission" }))).toBeNull();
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

  describe("AGENT_TAB_FACE", () => {
    it("draws no face, so every tab keeps its agent's own icon, and dots tabs by the agent's own rule", () => {
      expect(
        AGENT_TAB_FACE.useDrawFace()(tab({ agentSlug: "coco" }), {
          size: "xs",
          running: false,
          className: "",
        })
      ).toBeNull();
      expect(AGENT_TAB_FACE.dot).toBe(agentTabDot);
    });
  });
});
