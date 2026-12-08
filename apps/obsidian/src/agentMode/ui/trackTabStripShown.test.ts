import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { makeFakeWorkspaceApp } from "@/agentMode/ui/testing/fakeWorkspaceApp";
import { trackTabStripShown } from "@/agentMode/ui/trackTabStripShown";
import { CHAT_AGENT_VIEWTYPE } from "@/constants";
import type { Plugin } from "obsidian";

function track() {
  const workspace = makeFakeWorkspaceApp();
  Object.assign(workspace.app.workspace, { onLayoutReady: (run: () => void) => run() });
  const setTabStripShown = jest.fn();
  const plugin = { app: workspace.app, registerEvent: jest.fn(), register: jest.fn() };
  trackTabStripShown(
    plugin as unknown as Plugin,
    {
      setTabStripShown,
    } as unknown as AgentSessionManager
  );
  const shown = () => setTabStripShown.mock.calls.at(-1)?.[0];
  return { workspace, shown };
}

describe("trackTabStripShown", () => {
  describe("trackTabStripShown()", () => {
    it("reports the tab strip shown while any Agent Chat leaf is open, and hidden once the last one closes, for https://github.com/Brevilabs/obsidian-copilot-private/issues/849", () => {
      const { workspace, shown } = track();
      expect(shown()).toBe(false);

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1 });
      expect(shown()).toBe(true);

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 2 });
      expect(shown()).toBe(true);

      workspace.setLeaves({});
      expect(shown()).toBe(false);
    });
  });
});
