import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { CopilotHome, type CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { useChatInput } from "@/context/ChatInputContext";
import type CopilotPlugin from "@/main";
import { fireEvent, render, screen } from "@testing-library/react";
import React, { useEffect, useRef } from "react";

function ChatInput() {
  const { registerFocusHandler } = useChatInput();
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    registerFocusHandler(() => input.current?.focus());
    return () => registerFocusHandler(null);
  }, [registerFocusHandler]);
  return <textarea ref={input} aria-label="Chat input" />;
}

const mockChatView = jest.fn((props: Partial<AgentChatViewProps>) => (
  <div data-testid="chat-view">
    {props.aboveChat}
    {props.startScreen}
    <ChatInput />
  </div>
));
jest.mock("@/agentMode/ui/AgentChatView", () => ({
  AgentChatView: (props: Partial<AgentChatViewProps>) => mockChatView(props),
}));
const TEAMMATES = { selected: null } as unknown as AgentChatViewProps["teammates"];
const mockOpenProfile = jest.fn();
let mockProfileAgent: { slug: string } | null = null;
const CustomAgentsContext = React.createContext<AgentChatViewProps["customAgents"]>(undefined);
const FALL_LAUNCH = { id: "fall-launch", name: "Fall launch" } as AgentChatViewProps["project"];
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const FEATURES: CopilotHomeFeatures = {
  CustomAgentsProvider: CustomAgentsContext.Provider,
  useTeammates: jest.fn(() => TEAMMATES),
  useProfile: () => ({ agent: mockProfileAgent, open: mockOpenProfile, cover: (chat) => chat }),
  ReleaseUpdate: ({ visible }) => (visible ? <section aria-label="Release update" /> : null),
  useProject: (projectId) =>
    projectId === "fall-launch"
      ? { project: FALL_LAUNCH, folderPath: "copilot/projects/fall-launch" }
      : { project: undefined, folderPath: undefined },
};
const HISTORY = {};
jest.mock("@/agentMode/ui/hooks/useAgentHistoryControls", () => ({
  useAgentHistoryControls: () => HISTORY,
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */

function renderHome(
  hasMessages: boolean,
  projectId = "global",
  activeChatHasMessages?: boolean,
  sessionId = "session-1"
) {
  const manager = {
    getSession: (id: string) =>
      id === "session-1" ? { hasUserVisibleMessages: () => hasMessages } : null,
    getActiveSession: () => ({
      hasUserVisibleMessages: () => activeChatHasMessages ?? hasMessages,
    }),
    getActiveProjectId: () => projectId,
  } as unknown as AgentSessionManager;
  const plugin = {
    manifest: { version: "4.1.2" },
    openCopilotSettings: jest.fn(),
  };
  const props = {
    backend: {} as AgentChatViewProps["backend"],
    sessionId,
    chatInputId: "input-1",
    manager,
    plugin: plugin as unknown as CopilotPlugin,
    customAgents: undefined,
    hiddenAgentChats: undefined,
    onSaveChat: () => {},
    updateUserMessageHistory: () => {},
    features: FEATURES,
  };
  const { rerender } = render(<CopilotHome {...props} />);
  return {
    plugin,
    rerender: (next: boolean) => {
      hasMessages = next;
      rerender(<CopilotHome {...props} />);
    },
  };
}

function chatViewProps(): Partial<AgentChatViewProps> {
  return mockChatView.mock.lastCall?.[0] ?? {};
}

describe("CopilotHome", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileAgent = null;
  });

  describe("CopilotHome()", () => {
    it("ends the home's top row with Copilot settings, with no Copilot name and no chat tabs, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      const { plugin } = renderHome(false);

      expect(screen.queryByText("Copilot")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(plugin.openCopilotSettings).toHaveBeenCalledWith(window);
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByRole("tablist")).toBeNull();
    });

    it("hands the chat view the greeting What can I do for you? in place of the messages, so the first message keeps the input where it is, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(chatViewProps().renderStartScreen).toBeUndefined();
    });

    it("gives the chat view the picked teammate, the profile and no chat history controls", () => {
      renderHome(true);

      expect(chatViewProps()).toMatchObject({
        teammates: TEAMMATES,
        history: HISTORY,
        openProfile: mockOpenProfile,
        controls: {},
      });
    });

    it("hands the chat view the open chat's project and its folder, so a file attached in a project chat is kept with the project, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(true, "fall-launch");

      expect(chatViewProps()).toMatchObject({
        project: FALL_LAUNCH,
        projectFolderPath: "copilot/projects/fall-launch",
      });
    });

    it("shows only the chat, without the home's top line, once the chat has messages, and the top line again when New chat returns to the home", () => {
      const { rerender } = renderHome(true);
      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      const chatView = screen.getByTestId("chat-view");

      rerender(false);

      expect(screen.getByRole("button", { name: "Copilot settings" })).toBeTruthy();
      expect(screen.getByTestId("chat-view")).toBe(chatView);
    });

    it("puts the cursor in the input when a teammate's profile closes on its own, as when the teammate is deleted from it, so the keyboard does not drop to the page, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      mockProfileAgent = { slug: "leo" };
      const { rerender } = renderHome(false);
      expect(document.activeElement).toBe(document.body);

      mockProfileAgent = null;
      rerender(false);

      expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Chat input" }));
    });

    it("shows the chat it is handed, and hands its teammate hook that chat, while the manager's next chat is still empty as it loads, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(true, "global", false);

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(FEATURES.useTeammates).toHaveBeenLastCalledWith(expect.anything(), undefined, {
        sessionId: "session-1",
        chatInputId: "input-1",
        isLanding: false,
      });
    });

    it("shows no home for a chat that closed before the view handed the home the next one, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(false, "global", false, "closed-session");

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(FEATURES.useTeammates).toHaveBeenLastCalledWith(
        expect.anything(),
        undefined,
        expect.objectContaining({ sessionId: "closed-session", isLanding: false })
      );
    });

    it("floats the release update over the home, input included, and never over a chat", () => {
      const { rerender } = renderHome(false);
      expect(screen.getByRole("region", { name: "Release update" })).toBeTruthy();

      rerender(true);

      expect(screen.queryByRole("region", { name: "Release update" })).toBeNull();
    });
  });
});
