import type { LiveChatClient } from "@/agentMode/session/types";
import { ChatCardSlotsContext, type ChatCardSlot } from "@/agentMode/ui/chatCards";
import CopilotAgentView, { type AgentViewParts } from "@/agentMode/ui/CopilotAgentView";
import type CopilotPlugin from "@/main";
import { act, screen } from "@testing-library/react";
import type { WorkspaceLeaf } from "obsidian";
import React from "react";

const mockReadSlots = jest.fn();
jest.mock("@/agentMode/ui/AgentModeChat", () => ({
  AgentModeChat: function MockAgentModeChat() {
    mockReadSlots(React.useContext(ChatCardSlotsContext));
    return <p>Chat content</p>;
  },
}));

function makeView(parts: AgentViewParts) {
  const plugin = { app: { workspace: { on: jest.fn() } } } as unknown as CopilotPlugin;
  const leaf = { app: plugin.app } as unknown as WorkspaceLeaf;
  const view = new CopilotAgentView(
    leaf,
    plugin,
    undefined,
    undefined,
    {} as LiveChatClient,
    parts
  );
  view.registerEvent = jest.fn();
  view.containerEl.onWindowMigrated = jest.fn(() => jest.fn());
  document.body.appendChild(view.containerEl);
  return view;
}

describe("CopilotAgentView", () => {
  describe("CopilotAgentView", () => {
    describe("onOpen()", () => {
      it("renders the chat under the chat card slots the app handed the view, so the pane shows the app's cards (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", async () => {
        const chatCardSlots: readonly ChatCardSlot<unknown>[] = [];
        const view = makeView({ chatCardSlots });

        await act(() => view.onOpen());

        expect(await screen.findByText("Chat content")).toBeTruthy();
        expect(mockReadSlots).toHaveBeenLastCalledWith(chatCardSlots);
        await act(() => view.onClose());
      });
    });
  });
});
