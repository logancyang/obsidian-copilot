import { AgentChatView, type AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import type { AgentChatBackend } from "@/agentMode/session/AgentChatBackend";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { AgentChatMessage } from "@/agentMode/session/types";
import type { AgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import type { ProjectConfig } from "@/aiParams";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { AppContext } from "@/context";
import type CopilotPlugin from "@/main";
import { resetSettings } from "@/settings/model";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Notice, type App } from "obsidian";
import React from "react";

jest.mock("@/entitlement");

const mockInputProps = jest.fn((_props: { disabled?: boolean; placeholder?: string }) => {});
jest.mock("@/agentMode/ui/AgentChatInput", () => ({
  AgentChatInput: (props: { disabled?: boolean; placeholder?: string }) => {
    mockInputProps(props);
    return <div data-testid="chat-input" />;
  },
}));
const mockControlsProps = jest.fn((_props: object) => {});
jest.mock("@/agentMode/ui/AgentChatControls", () => ({
  AgentChatControls: (props: object) => {
    mockControlsProps(props);
    return <div data-testid="chat-controls" />;
  },
}));
jest.mock("@/agentMode/ui/AgentChatMessages", () => ({
  __esModule: true,
  default: () => <div data-testid="chat-messages" />,
}));
jest.mock("@/agentMode/ui/AgentModeStatus", () => ({ AgentModeStatus: () => null }));
jest.mock("@/agentMode/ui/ConnectorsAttentionBanner", () => ({
  ConnectorsAttentionBanner: () => null,
}));
jest.mock("@/agentMode/ui/AgentContextMeter", () => ({ __esModule: true, default: () => null }));
jest.mock("@/agentMode/ui/RunningTasksIndicator", () => ({ RunningTasksIndicator: () => null }));
jest.mock("@/agentMode/ui/ChatQuotePopover", () => ({ ChatQuotePopover: () => null }));

/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
let mockMessages: AgentChatMessage[] = [];
jest.mock("@/agentMode/ui/hooks/useAgentChatRuntimeState", () => ({
  useAgentChatRuntimeState: () => ({
    messages: mockMessages,
    isStarting: false,
    isTurnInFlight: false,
    isReplyRunning: false,
    hasPendingPlanPermission: false,
    currentPlan: null,
    pendingToolPermissions: [],
    pendingAskUserQuestions: [],
    chatStates: {},
    queuedPrompts: [],
    tasks: [],
  }),
}));
jest.mock("@/agentMode/ui/hooks/useAgentInputDrafts", () => ({
  useAgentInputDrafts: () => ({
    loading: false,
    quotes: [],
    queue: [],
    contextNotes: [],
    images: [],
    setQuotes: jest.fn(),
    setQueue: jest.fn(),
    setContextFolders: jest.fn(),
    setContextNotes: jest.fn(),
    addImages: jest.fn(),
  }),
}));
let mockChatArchived = false;
jest.mock("@/agentMode/ui/hooks/useIsChatArchived", () => ({
  useIsChatArchived: () => mockChatArchived,
}));
let mockDragActive = false;
jest.mock("@/hooks/useChatFileDrop", () => ({
  useChatFileDrop: () => ({ isDragActive: mockDragActive }),
}));
jest.mock("@/agentMode/ui/hooks/useChatInputAutoFocus", () => ({
  useChatInputAutoFocus: jest.fn(),
}));
jest.mock("@/agentMode/ui/hooks/useChatRelevantNotesContext", () => ({
  useChatRelevantNotesContext: () => {},
}));
jest.mock("@/agentMode/ui/hooks/useComposerFocusAfterLandingSend", () => ({
  useComposerFocusAfterLandingSend: () => {},
}));
jest.mock("@/agentMode/ui/hooks/useComposerFocusAfterTaskView", () => ({
  useComposerFocusAfterTaskView: () => () => {},
}));
const mockFocusAfterNewChat = jest.fn();
jest.mock("@/agentMode/ui/hooks/useComposerFocusAfterNewChat", () => ({
  useComposerFocusAfterNewChat: () => mockFocusAfterNewChat,
}));
jest.mock("@/agentMode/ui/useAgentModelPicker", () => ({ useAgentModelPicker: () => null }));
jest.mock("@/agentMode/ui/useAgentModePicker", () => ({ useAgentModePicker: () => null }));
jest.mock("@/agentMode/ui/useBackendDescriptor", () => ({
  useSessionBackendDescriptor: () => ({ openInstallUI: jest.fn() }),
}));

/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */

const ARCHIVE_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/968";
const DROP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/461";

const SENT: AgentChatMessage = { id: "m1", sender: "user", message: "Hi" } as AgentChatMessage;
const HISTORY_ITEMS = [{ id: "chats/a.md" }] as ChatHistoryItem[];

function chatManager(hasMessages: boolean | (() => boolean)): AgentSessionManager {
  const session = {
    internalId: "session-1",
    chatInputId: "input-1",
    backendId: "claude",
    hasUserVisibleMessages: typeof hasMessages === "function" ? hasMessages : () => hasMessages,
    getReportEvidence: () => undefined,
  };
  return {
    drafts: {},
    saveActiveSession: jest.fn(async () => null),
    getActiveSession: () => session,
    getSession: () => session,
    getSessionSourcePath: () => "chats/a.md",
    getSessionChatIds: () => ["chats/a.md", "claude:native-a"],
    getActiveChatUIState: () => null,
    getIsStarting: () => false,
    startNewChatInPlace: jest.fn(async () => session),
  } as unknown as AgentSessionManager;
}

const BACKEND = {
  acceptsMidTurnMessages: () => false,
  canWithdrawMessages: () => false,
  canStopTasks: () => false,
} as unknown as AgentChatBackend;

const TEAMMATES = {
  agents: [],
  selected: null,
  select: jest.fn(),
  switching: false,
  needsSetup: new Map(),
  gate: "full",
  newAgent: undefined,
  openCreateDialog: jest.fn(),
  getModels: jest.fn(),
} as unknown as AgentHomeTeammates;

function renderView(
  hasMessages: boolean,
  overrides: Partial<AgentChatViewProps> = {}
): { history: AgentHistoryControls; sendFirstMessage: () => void; manager: AgentSessionManager } {
  let sent = hasMessages;
  mockMessages = hasMessages ? [SENT] : [];
  const app = {} as App;
  const history = {
    getChatBookmarkState: jest.fn(),
    openSourceFile: jest.fn(),
    setActiveChatArchived: jest.fn(async () => {}),
    setActiveChatBookmarked: jest.fn(),
  } as unknown as AgentHistoryControls;
  const manager = chatManager(() => sent);
  const view = () => (
    <AppContext.Provider value={app}>
      <AgentChatView
        backend={BACKEND}
        sessionId="session-1"
        chatInputId="input-1"
        manager={manager}
        plugin={{ app, manifest: {}, connectionManager: {} } as unknown as CopilotPlugin}
        customAgents={undefined}
        hiddenAgentChats={undefined}
        onSaveChat={() => {}}
        updateUserMessageHistory={() => {}}
        container={null}
        history={history}
        teammates={TEAMMATES}
        openProfile={() => {}}
        project={undefined}
        projectFolderPath={undefined}
        projectMissing={false}
        controls={{ chatHistoryItems: HISTORY_ITEMS, onLoadHistory: jest.fn() }}
        dropOverlayOnInputOnly={false}
        renderStartScreen={(input) => <div data-testid="start-screen">{input}</div>}
        {...overrides}
      />
    </AppContext.Provider>
  );
  const { rerender } = render(view());
  const sendFirstMessage = () => {
    sent = true;
    mockMessages = [SENT];
    rerender(view());
  };
  return { history, sendFirstMessage, manager };
}

function landing(): string | undefined {
  return document.querySelector<HTMLElement>("[data-agent-landing]")?.dataset.agentLanding;
}

describe("AgentChatView", () => {
  beforeEach(() => {
    resetSettings();
    mockChatArchived = false;
    mockDragActive = false;
    jest.clearAllMocks();
  });

  describe("AgentChatView()", () => {
    it("renders the layout's start screen around the chat input while the chat has no messages", () => {
      renderView(false);

      expect(landing()).toBe("global");
      expect(within(screen.getByTestId("start-screen")).getByTestId("chat-input")).not.toBeNull();
      expect(screen.queryByTestId("chat-messages")).toBeNull();
      expect(screen.queryByTestId("chat-controls")).toBeNull();
    });

    it("marks the start screen as a project's when the chat belongs to a project", () => {
      renderView(false, { project: { id: "garden" } as ProjectConfig });

      expect(landing()).toBe("project");
    });

    it("shows the messages, the layout's chat controls and the chat input once the chat has messages", () => {
      renderView(true);

      expect(landing()).toBe("conversation");
      expect(screen.queryByTestId("start-screen")).toBeNull();
      expect(screen.getByTestId("chat-messages")).not.toBeNull();
      expect(screen.getByTestId("chat-input")).not.toBeNull();
      expect(mockControlsProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ chatHistoryItems: HISTORY_ITEMS, chatArchived: false })
      );
    });

    it("starts a new chat in place of this one from the controls' New chat, leaving this chat to run on its own", () => {
      const { manager } = renderView(true);
      const { onNewChat } = mockControlsProps.mock.lastCall?.[0] as { onNewChat: () => void };

      onNewChat();

      expect(manager.startNewChatInPlace).toHaveBeenCalledWith("session-1", "claude");
    });

    it("puts the cursor in the input of the chat New chat starts, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderView(true);
      const { onNewChat } = mockControlsProps.mock.lastCall?.[0] as { onNewChat: () => void };

      onNewChat();

      expect(mockFocusAfterNewChat).toHaveBeenCalledTimes(1);
    });

    it("hands the layout's top bar the New chat action and the chat's input box in a chat, and shows no top bar on the start screen, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1136", async () => {
      const topBar = jest.fn((startNewChat: () => Promise<void>, _inputBox: unknown) => (
        <button type="button" onClick={() => void startNewChat()}>
          Back
        </button>
      ));
      const { manager, sendFirstMessage } = renderView(false, { topBar });
      expect(screen.queryByRole("button", { name: "Back" })).toBeNull();

      sendFirstMessage();
      await act(async () => screen.getByRole("button", { name: "Back" }).click());

      expect(manager.startNewChatInPlace).toHaveBeenCalledWith("session-1", "claude");
      expect(mockFocusAfterNewChat).toHaveBeenCalledTimes(1);
      const { boxRef } = mockInputProps.mock.lastCall?.[0] as { boxRef?: object };
      expect(boxRef).toHaveProperty("current");
      expect(topBar.mock.lastCall?.[1]).toBe(boxRef);
    });

    it("leaves the chat for a new one before the layout's Shut down shuts it down, so the view never shows another running chat in its place, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1136", async () => {
      const onShutDownChat = jest.fn();
      const { manager } = renderView(true, { controls: { onShutDownChat } });
      const controls = mockControlsProps.mock.lastCall?.[0] as { onShutDownChat: () => void };

      await act(async () => controls.onShutDownChat());

      expect(manager.startNewChatInPlace).toHaveBeenCalledWith("session-1", "claude");
      expect(onShutDownChat).toHaveBeenCalledTimes(1);
      expect((manager.startNewChatInPlace as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
        onShutDownChat.mock.invocationCallOrder[0]
      );
    });

    it("shows the layout's content above the chat", () => {
      renderView(true, { aboveChat: <div data-testid="above-chat" /> });

      expect(screen.getByTestId("above-chat")).not.toBeNull();
    });

    it("disables the chat input and says so in a notice when the chat's project no longer exists", () => {
      renderView(false, { projectMissing: true });

      expect(landing()).toBe("project");
      expect(mockInputProps).toHaveBeenLastCalledWith(expect.objectContaining({ disabled: true }));
      expect(Notice).toHaveBeenCalledWith("This project no longer exists.");
    });

    it(`says an open chat is archived and unarchives it from the banner (${ARCHIVE_ISSUE})`, () => {
      mockChatArchived = true;
      const { history } = renderView(true);

      expect(screen.getByText("This chat is archived.")).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Unarchive" }));

      expect(history.setActiveChatArchived).toHaveBeenCalledWith(false);
    });

    it("says an open chat that the new home lists under Archived for its age is archived, with no mark in its note, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1135", () => {
      const { history } = renderView(true, { archivedChatIds: new Set(["claude:native-a"]) });

      expect(screen.getByText("This chat is archived.")).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Unarchive" }));

      expect(history.setActiveChatArchived).toHaveBeenCalledWith(false);
    });

    it("shows no archived banner in a chat the new home lists, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1135", () => {
      renderView(true, { archivedChatIds: new Set(["chats/other.md"]) });

      expect(screen.queryByText("This chat is archived.")).toBeNull();
    });

    it(`shows no archived banner on the start screen (${ARCHIVE_ISSUE})`, () => {
      mockChatArchived = true;
      renderView(false);

      expect(screen.queryByText("This chat is archived.")).toBeNull();
    });

    it(`places the file-drop overlay over the start screen's input when the layout asks for it (${DROP_ISSUE})`, () => {
      mockDragActive = true;
      renderView(false, { dropOverlayOnInputOnly: true });

      const startScreen = within(screen.getByTestId("start-screen"));

      expect(startScreen.getByText("Drop files here...")).not.toBeNull();
    });

    it("keeps the same chat input, with its cursor, when the first message turns a start screen given as content into the chat, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      const { sendFirstMessage } = renderView(false, {
        renderStartScreen: undefined,
        startScreen: <div data-testid="home-content" />,
      });
      const input = screen.getByTestId("chat-input");
      expect(screen.getByTestId("home-content")).not.toBeNull();
      expect(screen.queryByTestId("chat-controls")).toBeNull();

      sendFirstMessage();

      expect(screen.queryByTestId("home-content")).toBeNull();
      expect(screen.getByTestId("chat-messages")).not.toBeNull();
      expect(screen.getByTestId("chat-controls")).not.toBeNull();
      expect(screen.getByTestId("chat-input")).toBe(input);
    });

    it("names Copilot in the input's hint while no teammate is picked only when the layout asks for it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderView(false, { hintNamesCopilot: true });
      expect(mockInputProps).toHaveBeenLastCalledWith(
        expect.objectContaining({
          placeholder: "Ask Copilot anything • @ to add context • / for commands",
        })
      );
      cleanup();

      renderView(false);
      expect(mockInputProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ placeholder: undefined })
      );
    });

    it("places the file-drop overlay over the whole chat by default", () => {
      mockDragActive = true;
      renderView(false);

      expect(screen.getByText("Drop files here...")).not.toBeNull();
      expect(
        within(screen.getByTestId("start-screen")).queryByText("Drop files here...")
      ).toBeNull();
    });
  });
});
