import type { CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import CopilotAgentView from "@/agentMode/ui/CopilotAgentView";
import { EVENT_NAMES } from "@/constants";
import type CopilotPlugin from "@/main";
import { Scope, type WorkspaceLeaf } from "obsidian";

jest.mock("@/agentMode/ui/AgentModeChat", () => ({ AgentModeChat: () => null }));

interface ScopeHandler {
  modifiers: string[];
  key: string;
  func: () => boolean | void;
}

function createView(): CopilotAgentView {
  const app = { scope: new Scope() };
  return new CopilotAgentView(
    { app } as unknown as WorkspaceLeaf,
    { app } as unknown as CopilotPlugin,
    undefined,
    undefined,
    {} as CopilotHomeFeatures
  );
}

describe("CopilotAgentView", () => {
  describe("CopilotAgentView", () => {
    describe("constructor()", () => {
      it("makes Mod+F in the chat open find in chat instead of Obsidian's note search, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
        const view = createView();
        const onFind = jest.fn();
        view.eventTarget.addEventListener(EVENT_NAMES.FIND_IN_CHAT, onFind);
        const handler = (view.scope as unknown as { keys: ScopeHandler[] }).keys.find(
          ({ modifiers, key }) => modifiers.includes("Mod") && key === "f"
        );

        const result = handler?.func();

        expect(onFind).toHaveBeenCalledTimes(1);
        expect(result).toBe(false);
      });
    });
  });
});
