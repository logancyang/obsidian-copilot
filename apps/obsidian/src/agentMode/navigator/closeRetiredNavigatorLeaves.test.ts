import { closeRetiredNavigatorLeaves } from "@/agentMode/navigator/closeRetiredNavigatorLeaves";
import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import type { Workspace } from "obsidian";

describe("closeRetiredNavigatorLeaves", () => {
  describe("closeRetiredNavigatorLeaves()", () => {
    it("closes the docked Navigator tabs a saved workspace restores, once the layout is ready, since the Navigator lives in Copilot Chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const readyCallbacks: (() => void)[] = [];
      const detachLeavesOfType = jest.fn();
      const workspace = {
        onLayoutReady: (callback: () => void) => readyCallbacks.push(callback),
        detachLeavesOfType,
      } as unknown as Workspace;

      closeRetiredNavigatorLeaves(workspace);
      expect(detachLeavesOfType).not.toHaveBeenCalled();
      for (const callback of readyCallbacks) callback();

      expect(detachLeavesOfType).toHaveBeenCalledWith(SESSIONS_SIDEBAR_VIEWTYPE);
    });
  });
});
