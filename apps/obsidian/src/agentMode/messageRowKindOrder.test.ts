import { messageRowKinds } from "@/agentMode/messageRowKindOrder";
import type { AgentChatMessage } from "@/agentMode/session/types";
import { claimMessageRows } from "@/agentMode/ui/messageRowKinds";
import { formatAgentReply } from "@/agents/agentReply";
import { AI_SENDER, USER_SENDER } from "@/constants";
import type { App } from "obsidian";

const SAVES = [{ agentName: "Maya", memoryPath: "m.md", rule: "Flag video length first." }];

const RELAY_THAT_SAVED: AgentChatMessage = {
  id: "relay",
  sender: USER_SENDER,
  message: formatAgentReply({
    agent: "maya",
    name: "Maya",
    mention: "m1",
    reply: "Hi",
    changed: [],
  }),
  timestamp: null,
  isVisible: true,
  memorySaves: SAVES,
};

const REPLY_THAT_SAVED: AgentChatMessage = {
  id: "reply",
  sender: AI_SENDER,
  message: "Noted.",
  timestamp: null,
  isVisible: true,
  memorySaves: SAVES,
};

describe("messageRowKindOrder", () => {
  describe("messageRowKinds()", () => {
    it("lists the asked-teammate rows before the saved-memory lines, so a relayed reply that saved a rule draws as the relay card with the rule inside it rather than as a plain message with the rule above (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
      const kinds = messageRowKinds({} as App);
      const claimed = claimMessageRows([RELAY_THAT_SAVED, REPLY_THAT_SAVED], kinds);

      expect(kinds).toHaveLength(2);
      expect(claimed.get("relay")?.kind).toBe(kinds[0]);
      expect(claimed.get("relay")?.kind.typedByUser).toBe(false);
      expect(claimed.get("reply")?.kind).toBe(kinds[1]);
    });

    it("returns a frozen list, so a pane cannot reorder the app's kinds", () => {
      expect(Object.isFrozen(messageRowKinds({} as App))).toBe(true);
    });
  });
});
