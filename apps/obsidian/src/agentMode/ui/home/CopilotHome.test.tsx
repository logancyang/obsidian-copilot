import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { CopilotHome, type CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type CopilotPlugin from "@/main";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const mockChatView = jest.fn((props: Partial<AgentChatViewProps>) => (
  <div data-testid="chat-view">
    {props.aboveChat}
    {props.startScreen}
  </div>
));
jest.mock("@/agentMode/ui/AgentChatView", () => ({
  AgentChatView: (props: Partial<AgentChatViewProps>) => mockChatView(props),
}));
const NO_TEAMMATES = { selected: null, agents: [] } as unknown as AgentChatViewProps["teammates"];
const WITH_TEAMMATES = {
  selected: { slug: "maya", name: "Maya" },
  agents: [{ slug: "maya", name: "Maya" }],
} as unknown as AgentChatViewProps["teammates"];
let mockTeammates = NO_TEAMMATES;
const mockUseTeammates = jest.fn(
  (..._args: Parameters<CopilotHomeFeatures["useTeammates"]>) => mockTeammates
);
const mockOpenProfile = jest.fn();
const LOCKED_ROSTER = { onOpen: jest.fn() };
const mockTeammatePicker = jest.fn(
  (_props: React.ComponentProps<CopilotHomeFeatures["TeammatePicker"]>) => (
    <button type="button">Maya</button>
  )
);
const CustomAgentsContext = React.createContext<AgentChatViewProps["customAgents"]>(undefined);
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const FALL_LAUNCH = { id: "fall-launch", name: "Fall launch" } as AgentChatViewProps["project"];
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const FEATURES: CopilotHomeFeatures = {
  CustomAgentsProvider: CustomAgentsContext.Provider,
  useTeammates: (...args) => mockUseTeammates(...args),
  useProfile: () => ({ open: mockOpenProfile, cover: (chat) => chat, lockedRoster: LOCKED_ROSTER }),
  TeammatePicker: (props) => mockTeammatePicker(props),
  ReleaseUpdate: ({ visible }) => (visible ? <section aria-label="Release update" /> : null),
  teammateTitle: (teammate) => teammate.title,
  useProject: (projectId) =>
    projectId === "fall-launch"
      ? { project: FALL_LAUNCH, folderPath: "copilot/projects/fall-launch" }
      : { project: undefined, folderPath: undefined },
};
const HISTORY = {};
jest.mock("@/agentMode/ui/hooks/useAgentHistoryControls", () => ({
  useAgentHistoryControls: () => HISTORY,
}));
const mockFocusInput = jest.fn();
jest.mock("@/context/ChatInputContext", () => ({
  ChatInputProvider: ({ children }: { children: React.ReactNode }) => children,
  useChatInput: () => ({ focusInput: mockFocusInput }),
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const mockRelevantNotes = jest.fn(
  (_props: { app: unknown; onOpenPane: () => void; onAddToChat: (note: unknown) => void }) => (
    <button type="button">Relevant notes</button>
  )
);
jest.mock("@/agentMode/ui/home/CopilotHomeRelevantNotes", () => ({
  CopilotHomeRelevantNotes: (props: Parameters<typeof mockRelevantNotes>[0]) =>
    mockRelevantNotes(props),
}));

function renderHome(hasMessages: boolean, projectId = "global") {
  const manager = {
    getActiveSession: () => ({ hasUserVisibleMessages: () => hasMessages }),
    getActiveProjectId: () => projectId,
  } as unknown as AgentSessionManager;
  const plugin = {
    app: { name: "app" },
    manifest: { version: "4.1.2" },
    openCopilotSettings: jest.fn(),
    activateRelevantNotesView: jest.fn(() => Promise.resolve(null)),
    addNoteToActiveChat: jest.fn(() => Promise.resolve()),
  };
  const props = {
    backend: {} as AgentChatViewProps["backend"],
    sessionId: "session-1",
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
    mockTeammates = NO_TEAMMATES;
    Object.defineProperty(HTMLElement.prototype, "isShown", {
      value: () => true,
      configurable: true,
    });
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

    it("puts Relevant notes in the home's top row before Copilot settings, opening the Relevant Notes pane and adding notes to the chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/1139)", () => {
      const { plugin } = renderHome(false);
      const note = { path: "Launch/Pricing page.md" };

      expect(
        screen
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      ).toEqual(expect.arrayContaining(["Relevant notes", "Copilot settings"]));
      const props = mockRelevantNotes.mock.lastCall?.[0];
      props?.onOpenPane();
      props?.onAddToChat(note);

      expect(props?.app).toBe(plugin.app);
      expect(plugin.activateRelevantNotesView).toHaveBeenCalledTimes(1);
      expect(plugin.addNoteToActiveChat).toHaveBeenCalledWith(note);
    });

    it.each([
      ["puts the cursor in the home's input while the home stays in view", true, 1],
      ["leaves the cursor alone when the pane opens as a tab over Copilot Chat", false, 0],
    ])(
      "after Open in separate pane, %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/1139)",
      async (_behavior, shown, focusCalls) => {
        const isShown = jest.fn(() => shown);
        Object.defineProperty(HTMLElement.prototype, "isShown", {
          value: isShown,
          configurable: true,
        });
        const { plugin } = renderHome(false);

        mockRelevantNotes.mock.lastCall?.[0].onOpenPane();
        await plugin.activateRelevantNotesView.mock.results[0].value;

        expect(isShown).toHaveBeenCalled();
        expect(mockFocusInput).toHaveBeenCalledTimes(focusCalls);
      }
    );

    it("hands the chat view the greeting What can I do for you? in place of the messages, so the first message keeps the input where it is, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(chatViewProps().renderStartScreen).toBeUndefined();
    });

    it("gives the chat view the picked teammate, the profile and no chat history controls", () => {
      renderHome(true);

      expect(chatViewProps()).toMatchObject({
        teammates: NO_TEAMMATES,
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
      expect(screen.queryByRole("button", { name: "Relevant notes" })).toBeNull();
      const chatView = screen.getByTestId("chat-view");

      rerender(false);

      expect(screen.getByRole("button", { name: "Copilot settings" })).toBeTruthy();
      expect(screen.getByTestId("chat-view")).toBe(chatView);
    });

    it(`puts the teammate button, with the picked teammate, the profile and the lock, below the greeting on the line above the input, and keeps a teammate picked (${ISSUE})`, () => {
      mockTeammates = WITH_TEAMMATES;
      renderHome(false);

      const greeting = screen.getByText("What can I do for you?");
      const button = screen.getByRole("button", { name: "Maya" });
      expect(
        greeting.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(mockTeammatePicker).toHaveBeenLastCalledWith({
        teammates: WITH_TEAMMATES,
        store: undefined,
        openProfile: mockOpenProfile,
        locked: LOCKED_ROSTER,
        teammateTitle: FEATURES.teammateTitle,
        focusInput: expect.any(Function) as () => void,
      });
      expect(mockUseTeammates).toHaveBeenLastCalledWith(
        expect.anything(),
        undefined,
        { sessionId: "session-1", chatInputId: "input-1", isLanding: true },
        { keepTeammatePicked: true }
      );
    });

    it(`greets with What can I do for you? with or without teammates (${ISSUE})`, () => {
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      cleanup();

      mockTeammates = WITH_TEAMMATES;
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
    });

    it("floats the release update over the home, input included, and never over a chat", () => {
      const { rerender } = renderHome(false);
      expect(screen.getByRole("region", { name: "Release update" })).toBeTruthy();

      rerender(true);

      expect(screen.queryByRole("region", { name: "Release update" })).toBeNull();
    });
  });
});
