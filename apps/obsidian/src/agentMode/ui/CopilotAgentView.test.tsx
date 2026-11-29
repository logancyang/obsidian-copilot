import type { LiveChatClient } from "@/agentMode/session/types";
import { ChatCardSlotsContext, type ChatCardSlot } from "@/agentMode/ui/chatCards";
import { MessageRowKindsContext, type MessageRowKind } from "@/agentMode/ui/messageRowKinds";
import { AGENT_TAB_FACE, TabFaceContext } from "@/agentMode/ui/tabFaces";
import CopilotAgentView, { type AgentViewParts } from "@/agentMode/ui/CopilotAgentView";
import { TaskOutputReaderContext } from "@/agentMode/ui/hooks/useTaskOutputTail";
import type CopilotPlugin from "@/main";
import { act, screen } from "@testing-library/react";
import type { WorkspaceLeaf } from "obsidian";
import React from "react";

const mockReadParts = jest.fn();
jest.mock("@/agentMode/ui/AgentModeChat", () => ({
  AgentModeChat: function MockAgentModeChat() {
    mockReadParts({
      chatCardSlots: React.useContext(ChatCardSlotsContext),
      messageRowKinds: React.useContext(MessageRowKindsContext),
      tabFace: React.useContext(TabFaceContext),
      createTaskOutputReader: React.useContext(TaskOutputReaderContext),
    });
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
      it("renders the chat under the chat card slots, the message row kinds, the tab face and the output reader the app handed the view, so the pane shows the app's cards and rows, the strip its faces, and a task's output (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", async () => {
        const parts: AgentViewParts = {
          chatCardSlots: [] as readonly ChatCardSlot<unknown>[],
          messageRowKinds: [] as readonly MessageRowKind<unknown>[],
          tabFace: { ...AGENT_TAB_FACE },
          createTaskOutputReader: jest.fn(),
        };
        const view = makeView(parts);

        await act(() => view.onOpen());

        expect(await screen.findByText("Chat content")).toBeTruthy();
        expect(mockReadParts).toHaveBeenLastCalledWith(parts);
        await act(() => view.onClose());
      });
    });
  });
});
