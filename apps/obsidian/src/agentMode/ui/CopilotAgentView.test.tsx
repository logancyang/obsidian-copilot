import type { ToolCardKind } from "@/agentMode/ui/activityGroups";
import CopilotAgentView from "@/agentMode/ui/CopilotAgentView";
import { ToolCardKindsContext } from "@/agentMode/ui/toolCardKinds";
import type CopilotPlugin from "@/main";
import { act, screen } from "@testing-library/react";
import type { WorkspaceLeaf } from "obsidian";
import React from "react";

const mockReadKinds = jest.fn();
jest.mock("@/agentMode/ui/AgentModeChat", () => ({
  AgentModeChat: function MockAgentModeChat() {
    mockReadKinds(React.useContext(ToolCardKindsContext));
    return <p>Chat content</p>;
  },
}));

function makeView(toolCardKinds: readonly ToolCardKind[]) {
  const plugin = { app: { workspace: { on: jest.fn() } } } as unknown as CopilotPlugin;
  const leaf = { app: plugin.app } as unknown as WorkspaceLeaf;
  const view = new CopilotAgentView(leaf, plugin, undefined, undefined, toolCardKinds);
  view.registerEvent = jest.fn();
  view.containerEl.onWindowMigrated = jest.fn(() => jest.fn());
  document.body.appendChild(view.containerEl);
  return view;
}

describe("CopilotAgentView", () => {
  describe("CopilotAgentView", () => {
    describe("onOpen()", () => {
      it("renders the chat under the tool card kinds the app handed the view, so the trail draws the app's cards (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", async () => {
        const kinds: readonly ToolCardKind[] = [{ place: () => null, render: () => null }];
        const view = makeView(kinds);

        await act(() => view.onOpen());

        expect(await screen.findByText("Chat content")).toBeTruthy();
        expect(mockReadKinds).toHaveBeenLastCalledWith(kinds);
        await act(() => view.onClose());
      });
    });
  });
});
