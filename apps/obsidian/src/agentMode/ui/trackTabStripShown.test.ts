import { makeFakeWorkspaceApp } from "@/agentMode/ui/testing/fakeWorkspaceApp";
import { setNavigatorAccess } from "@/agentMode/ui/testing/navigatorAccess";
import { trackTabStripShown } from "@/agentMode/ui/trackTabStripShown";
import { CHAT_AGENT_VIEWTYPE, SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import type { HostCommand } from "@copilot/protocol/commands";
import type { Plugin } from "obsidian";

jest.mock("@/entitlement");

function track() {
  const workspace = makeFakeWorkspaceApp();
  Object.assign(workspace.app.workspace, { onLayoutReady: (run: () => void) => run() });
  const hostCommand = jest.fn(async (_: HostCommand) => ({ ok: true }) as const);
  const plugin = { app: workspace.app, registerEvent: jest.fn(), register: jest.fn() };
  trackTabStripShown(plugin as unknown as Plugin, { hostCommand });
  const shown = () => {
    const command = hostCommand.mock.calls.at(-1)?.[0];
    return command?.name === "setTabStripShown" ? command.shown : undefined;
  };
  return { workspace, shown };
}

describe("trackTabStripShown", () => {
  describe("trackTabStripShown()", () => {
    it("tells the host the tab strip is shown while an Agent Chat leaf is open and the Navigator is closed, and hidden once the Navigator opens or the last Agent Chat leaf closes for https://github.com/Brevilabs/obsidian-copilot-private/issues/849", async () => {
      await setNavigatorAccess("supporter");
      const { workspace, shown } = track();
      expect(shown()).toBe(false);

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1 });
      expect(shown()).toBe(true);

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1, [SESSIONS_SIDEBAR_VIEWTYPE]: 1 });
      expect(shown()).toBe(false);

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 2 });
      expect(shown()).toBe(true);

      workspace.setLeaves({});
      expect(shown()).toBe(false);
    });

    it("keeps telling the host the tab strip is shown beside a Navigator leaf blocked for a user without Navigator access for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const { workspace, shown } = track();

      workspace.setLeaves({ [CHAT_AGENT_VIEWTYPE]: 1, [SESSIONS_SIDEBAR_VIEWTYPE]: 1 });

      expect(shown()).toBe(true);
    });
  });
});
