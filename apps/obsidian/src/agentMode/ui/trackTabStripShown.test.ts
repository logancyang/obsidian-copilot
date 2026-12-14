import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { makeFakeWorkspaceApp } from "@/agentMode/ui/testing/fakeWorkspaceApp";
import { trackTabStripShown } from "@/agentMode/ui/trackTabStripShown";
import { CHAT_AGENT_VIEWTYPE } from "@/constants";
import type { Plugin } from "obsidian";

function track() {
  const workspace = makeFakeWorkspaceApp();
  Object.assign(workspace.app.workspace, { onLayoutReady: (run: () => void) => run() });
  const setTabStrip = jest.fn();
  let newHome = false;
  const listeners = new Set<() => void>();
  const plugin = { app: workspace.app, registerEvent: jest.fn(), register: jest.fn() };
  const manager = { setTabStrip } as Pick<AgentSessionManager, "setTabStrip">;
  trackTabStripShown(plugin as unknown as Plugin, manager, {
    isNewHome: () => newHome,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const tabStrip = () => setTabStrip.mock.calls.at(-1)?.[0];
  const showNewHome = (shown: boolean) => {
    newHome = shown;
    listeners.forEach((listener) => listener());
  };
  return { workspace, tabStrip, showNewHome };
}

describe("trackTabStripShown", () => {
  describe("trackTabStripShown()", () => {
    it("reports the tab strip shown while any Agent Chat leaf is open, and hidden once the last one closes, for https://github.com/Brevilabs/obsidian-copilot-private/issues/849", () => {
      const { workspace, tabStrip } = track();
      expect(tabStrip()).toBe("hidden");

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1 });
      expect(tabStrip()).toBe("shown");

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 2 });
      expect(tabStrip()).toBe("shown");

      workspace.setLeaves({});
      expect(tabStrip()).toBe("hidden");
    });

    it("reports no tab strip at all while Copilot Chat shows the new home, open or closed, and the tab strip again once today's layout returns, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      const { workspace, tabStrip, showNewHome } = track();
      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1 });

      showNewHome(true);
      expect(tabStrip()).toBe("none");

      workspace.setLeaves({});
      expect(tabStrip()).toBe("none");

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1 });
      showNewHome(false);
      expect(tabStrip()).toBe("shown");
    });
  });
});
