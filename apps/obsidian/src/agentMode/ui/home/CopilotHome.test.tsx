import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { CopilotHome, type CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { AppContext } from "@/context";
import { App } from "obsidian";
import { EVERY_CHAT_SCOPE } from "@/agentMode/session/types";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type CopilotPlugin from "@/main";
import { useChatInput } from "@/context/ChatInputContext";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { chatBookmark, makeBookmarksApp } from "@/utils/testing/fakeBookmarks";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React, { useEffect } from "react";

const mockFocusInput = jest.fn();
const mockStartNewChat = jest.fn(async () => {});
const NO_INPUT_BOX = { current: null };
const mockChatView = jest.fn((props: Partial<AgentChatViewProps>) => (
  <div data-testid="chat-view">
    {props.topBar?.(mockStartNewChat, NO_INPUT_BOX)}
    {props.aboveChat}
    {props.renderStartScreen?.(<div data-testid="composer" className={props.composerClassName} />)}
  </div>
));
function MockChatView(props: Partial<AgentChatViewProps>) {
  const { registerFocusHandler } = useChatInput();
  useEffect(() => registerFocusHandler(mockFocusInput), [registerFocusHandler]);
  return mockChatView(props);
}
jest.mock("@/agentMode/ui/AgentChatView", () => ({
  AgentChatView: (props: Partial<AgentChatViewProps>) => MockChatView(props),
}));
const NO_TEAMMATES = {
  selected: null,
  agents: [],
  loaded: true,
} as unknown as AgentChatViewProps["teammates"];
const WITH_TEAMMATES = {
  selected: { slug: "maya", name: "Maya" },
  agents: [{ slug: "maya", name: "Maya" }],
  loaded: true,
} as unknown as AgentChatViewProps["teammates"];
let mockTeammates = NO_TEAMMATES;
const mockUseTeammates = jest.fn(
  (..._args: Parameters<CopilotHomeFeatures["useTeammates"]>) => mockTeammates
);
const mockOpenProfile = jest.fn();
const mockOpenChat = jest.fn(async (_id: string) => {});
const LOCKED_ROSTER = { onOpen: jest.fn() };
let mockLockedRoster: typeof LOCKED_ROSTER | undefined = LOCKED_ROSTER;
const mockRenameModal = jest.fn();
jest.mock("@/agentMode/ui/RenameChatModal", () => ({
  RenameChatModal: jest.fn().mockImplementation((...args: unknown[]) => {
    mockRenameModal(...args);
    return { open: jest.fn() };
  }),
}));
const mockProfileOptions = jest.fn(
  (_options: Parameters<CopilotHomeFeatures["useProfile"]>[0]) => {}
);
const mockTeammatePicker = jest.fn(
  (_props: React.ComponentProps<CopilotHomeFeatures["TeammatePicker"]>) => (
    <button type="button">Maya</button>
  )
);
const mockProjectPicker = jest.fn(
  (_props: React.ComponentProps<CopilotHomeFeatures["ProjectPicker"]>) => (
    <button type="button">Project picker</button>
  )
);
const mockPickProject = jest.fn();
let mockNewChatProjectId = "global";
let mockProjectsLoaded = true;
const mockUseNewChatProject = jest.fn(
  (..._args: Parameters<CopilotHomeFeatures["useNewChatProject"]>) => ({
    projectId: mockNewChatProjectId,
    pick: mockPickProject,
    projects: [FALL_LAUNCH],
    projectsLoaded: mockProjectsLoaded,
  })
);
const mockVaultStorage = new Map<string, unknown>();
const VAULT_STORAGE = {
  loadLocalStorage: (key: string) => mockVaultStorage.get(key) ?? null,
  saveLocalStorage: (key: string, value: unknown) => void mockVaultStorage.set(key, value),
};
const mockChatProject = jest.fn(
  (_props: React.ComponentProps<CopilotHomeFeatures["ChatProject"]>) => (
    <button type="button">Chat project</button>
  )
);
const ISSUE_1137 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";
let mockProfileAgent: { slug: string } | null = null;
const CustomAgentsContext = React.createContext<AgentChatViewProps["customAgents"]>(undefined);
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const FALL_LAUNCH = { id: "fall-launch", name: "Fall launch" } as NonNullable<
  AgentChatViewProps["project"]
>;
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const FEATURES: CopilotHomeFeatures = {
  CustomAgentsProvider: CustomAgentsContext.Provider,
  useTeammates: (...args) => mockUseTeammates(...args),
  useProfile: (options) => {
    mockProfileOptions(options);
    return {
      agent: mockProfileAgent,
      open: mockOpenProfile,
      openChat: mockOpenChat,
      cover: (chat) => chat,
      lockedRoster: mockLockedRoster,
    };
  },
  TeammatePicker: (props) => mockTeammatePicker(props),
  ProjectPicker: (props) => mockProjectPicker(props),
  useNewChatProject: (...args) => mockUseNewChatProject(...args),
  ChatProject: (props) => mockChatProject(props),
  ReleaseUpdate: ({ visible }) => (visible ? <section aria-label="Release update" /> : null),
  teammateTitle: (teammate) => teammate.title,
  useProject: (projectId) =>
    projectId === "fall-launch"
      ? { project: FALL_LAUNCH, folderPath: "copilot/projects/fall-launch" }
      : { project: undefined, folderPath: undefined },
  useProjectNames: () => ({ "fall-launch": "Fall launch", archived: "Old trip" }),
  useArchivedProjects: () => mockArchivedProjects,
  useAutoArchiveMs: () => mockQuietMs,
};
let mockQuietMs = 0;
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const HISTORY: {
  chatHistoryItems: ChatHistoryItem[];
  archivedChatItems: ChatHistoryItem[];
  historyLoaded: boolean;
  loadChatHistory: jest.Mock;
  setChatArchived: jest.Mock;
  closeSession: jest.Mock;
  setActiveChatArchived: jest.Mock;
} = {
  chatHistoryItems: [],
  archivedChatItems: [],
  historyLoaded: true,
  loadChatHistory: jest.fn(async () => {}),
  setChatArchived: jest.fn(async (_id: string, _archived: boolean) => {}),
  closeSession: jest.fn(async (_id: string) => {}),
  setActiveChatArchived: jest.fn(async (_archived: boolean) => {}),
};
let mockArchivedProjects: Array<{ id: string; name: string; archivedAt?: number }> = [];
const mockSetProjectArchived = jest.fn(async (_id: string, _archived: boolean) => {});
jest.mock("@/projects/ProjectFileManager", () => ({
  ProjectFileManager: {
    getInstance: () => ({ setProjectArchived: mockSetProjectArchived }),
  },
}));
const mockUseHistory = jest.fn((..._args: unknown[]) => HISTORY);
jest.mock("@/agentMode/ui/hooks/useAgentHistoryControls", () => ({
  useAgentHistoryControls: (...args: unknown[]) => mockUseHistory(...args),
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const mockRelevantNotes = jest.fn(
  (_props: {
    app: unknown;
    onOpenPane: () => void;
    onAddToChat: (note: unknown) => void;
    container: HTMLElement | null;
  }) => <button type="button">Relevant notes</button>
);
jest.mock("@/agentMode/ui/home/CopilotHomeRelevantNotes", () => ({
  CopilotHomeRelevantNotes: (props: Parameters<typeof mockRelevantNotes>[0]) =>
    mockRelevantNotes(props),
}));

const CHAT = {
  label: "Pricing page copy" as string | null,
  agentSlug: null as string | null,
  chatIds: ["chats/pricing.md"],
  onLabelChanged: () => {},
};
const mockRenameSession = jest.fn((_id: string, _label: string) => {});

function renderHome(
  hasMessages: boolean,
  projectId = "global",
  app: unknown = { metadataCache: { on: () => ({}), offref: () => {} } }
) {
  const session = {
    internalId: "session-1",
    backendId: "claude",
    get agentSlug() {
      return CHAT.agentSlug;
    },
    hasUserVisibleMessages: () => hasMessages,
    getLabel: () => CHAT.label,
    subscribe: (listener: { onLabelChanged: () => void }) => {
      CHAT.onLabelChanged = listener.onLabelChanged;
      return () => {};
    },
  };
  const manager = {
    getActiveSession: () => session,
    renameSession: mockRenameSession,
    getSessionChatIds: () => CHAT.chatIds,
    getActiveProjectId: () => projectId,
    subscribe: () => () => {},
    getHistoryRevision: () => 0,
    getOpenChatIds: () => NO_IDS,
    getRunningChatIds: () => mockRunning,
    getWaitingChatIds: () => mockWaiting,
    getAttentionChatIds: () => NO_IDS,
    shutDownChats: mockShutDownChats,
  } as unknown as AgentSessionManager;
  const plugin = {
    app: Object.assign(app as object, VAULT_STORAGE),
    manifest: { version: "4.1.2" },
    openCopilotSettings: jest.fn(),
    openCopilotSearch: jest.fn(async () => {}),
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
  const { rerender, container } = render(<CopilotHome {...props} />, { wrapper: AppProvider });
  return {
    container,
    plugin,
    rerender: (next: boolean) => {
      hasMessages = next;
      rerender(<CopilotHome {...props} />);
    },
    showChat: (sessionId: string) => rerender(<CopilotHome {...props} sessionId={sessionId} />),
  };
}

function chatViewProps(): Partial<AgentChatViewProps> {
  return mockChatView.mock.lastCall?.[0] ?? {};
}

const NO_IDS: ReadonlySet<string> = new Set();
let mockRunning = NO_IDS;
let mockWaiting = NO_IDS;
const mockShutDownChats = jest.fn(async (_ids: ReadonlySet<string>) => {});
const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const ISSUE_1136 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const NOW = Date.parse("2026-12-01T12:00:00Z");
const HOUR = 60 * 60_000;

function repliedChat(id: string, title: string, lastReplyAt: number): ChatHistoryItem {
  return listedChat({ id, title, createdAt: new Date(lastReplyAt - HOUR), lastReplyAt });
}

function listedChat(overrides: Partial<ChatHistoryItem>): ChatHistoryItem {
  return {
    id: "chats/a.md",
    title: "A",
    createdAt: new Date("2026-12-01T10:00:00Z"),
    lastAccessedAt: new Date("2026-12-01T10:00:00Z"),
    ...overrides,
  };
}

const APP = new App();

function AppProvider({ children }: { children: React.ReactNode }) {
  return <AppContext.Provider value={APP}>{children}</AppContext.Provider>;
}

const RealIntersectionObserver = window.IntersectionObserver;
let observed: { target: Element; callback: IntersectionObserverCallback }[] = [];

function reachListEnd() {
  for (const { target, callback } of observed) {
    if (target === target.parentElement?.lastElementChild) {
      callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    }
  }
}

const ISSUE_1140 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1140";
let paneHeight = 800;
let resizeObservers: Array<() => void> = [];

const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

function allChatsLink(): HTMLElement {
  return screen.getByRole("button", { name: "All chats" });
}

function openAllChats() {
  fireEvent.click(allChatsLink());
}

function homeHeader(): HTMLElement {
  return document.querySelector("[data-copilot-home]")!.firstElementChild as HTMLElement;
}

function backButton(): HTMLElement {
  return within(homeHeader()).getByRole("button", { name: "Back" });
}

function openHistory() {
  openAllChats();
  fireEvent.click(screen.getByRole("button", { name: "History" }));
}

function leaveAllChats() {
  fireEvent.click(backButton());
}

function resizePane(height: number) {
  paneHeight = height;
  act(() => resizeObservers.forEach((callback) => callback()));
}

describe("CopilotHome", () => {
  beforeAll(() => installRadixMenuPolyfills());

  beforeEach(() => {
    paneHeight = 800;
    resizeObservers = [];
    (window as { ResizeObserver?: unknown }).ResizeObserver = jest.fn((callback: () => void) => ({
      observe: () => resizeObservers.push(callback),
      disconnect: jest.fn(),
    }));
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => paneHeight,
    });
    observed = [];
    window.IntersectionObserver = jest.fn((callback: IntersectionObserverCallback) => ({
      observe: (target: Element) => observed.push({ target, callback }),
      disconnect: jest.fn(),
    })) as unknown as typeof IntersectionObserver;
    jest.clearAllMocks();
    mockTeammates = NO_TEAMMATES;
    Object.defineProperty(HTMLElement.prototype, "isShown", {
      value: () => true,
      configurable: true,
    });
    mockNewChatProjectId = "global";
    mockProjectsLoaded = true;
    mockVaultStorage.clear();
    mockLockedRoster = LOCKED_ROSTER;
    CHAT.label = "Pricing page copy";
    CHAT.agentSlug = null;
    CHAT.chatIds = ["chats/pricing.md"];
    HISTORY.chatHistoryItems = [];
    HISTORY.archivedChatItems = [];
    mockArchivedProjects = [];
    HISTORY.historyLoaded = true;
    mockRunning = NO_IDS;
    mockWaiting = NO_IDS;
    mockQuietMs = 48 * HOUR;
    jest.useFakeTimers({ now: NOW });
    mockProfileAgent = null;
  });

  afterEach(() => {
    jest.useRealTimers();
    window.IntersectionObserver = RealIntersectionObserver;
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
  });

  describe("CopilotHome()", () => {
    it(`puts the chat pane's Copilot header across the home: the name Copilot, then Find notes with Copilot search under the plain search icon, Relevant notes and Copilot settings, with no search field, no filter and no chat tabs (${ISSUE_1146})`, () => {
      const { plugin } = renderHome(false);

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(
        screen
          .getAllByRole("button")
          .slice(0, 3)
          .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      ).toEqual(["Find notes with Copilot search", "Relevant notes", "Copilot settings"]);
      expect(
        screen
          .getByRole("button", { name: "Find notes with Copilot search" })
          .querySelector("svg.lucide-search")
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Search chats" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Filter chats" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Find notes with Copilot search" }));
      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(plugin.openCopilotSearch).toHaveBeenCalledTimes(1);
      expect(plugin.openCopilotSettings).toHaveBeenCalledWith(window);
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByRole("tablist")).toBeNull();
    });

    it(`gives All chats a header of its own, Back and the name All chats with no Relevant notes or settings, with the search field, which opens Copilot search, and the filter under it, and brings the home's header back on leaving it; a chat shows neither (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/a.md", "A", NOW - HOUR)];
      const { plugin, rerender } = renderHome(false);

      openAllChats();
      expect(within(homeHeader()).getByRole("heading", { name: "All chats" })).toBeTruthy();
      expect(
        within(homeHeader())
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label"))
      ).toEqual(["Back"]);
      const searchField = screen.getByRole("button", { name: "Search chats" });
      expect(searchField.nextElementSibling).toBe(
        screen.getByRole("button", { name: "Filter chats" })
      );
      expect(screen.queryByRole("button", { name: "Relevant notes" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
      expect(plugin.openCopilotSearch).toHaveBeenCalledTimes(1);

      leaveAllChats();
      expect(screen.getByRole("button", { name: "Find notes with Copilot search" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Search chats" })).toBeNull();

      rerender(true);
      expect(screen.queryByRole("button", { name: "Find notes with Copilot search" })).toBeNull();
      expect(screen.queryByRole("heading", { name: "All chats" })).toBeNull();
    });

    it(`names the archived view Archive in the same header, keeping the search field and filter, and Back or Escape there returns to All chats with the keyboard on its archive row (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/a.md", "A", NOW - HOUR)];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      renderHome(false);

      openHistory();
      expect(screen.getByRole("heading", { name: "Archive" })).toBeTruthy();
      expect(document.activeElement).toBe(backButton());
      expect(screen.getByRole("button", { name: "Filter chats" })).toBeTruthy();
      fireEvent.click(backButton());
      expect(screen.getByRole("heading", { name: "All chats" })).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "History" }));

      fireEvent.click(screen.getByRole("button", { name: "History" }));
      fireEvent.keyDown(screen.getByRole("button", { name: /Old trip notes/ }), { key: "Escape" });
      expect(screen.getByRole("heading", { name: "All chats" })).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "History" }));
    });

    it("puts Relevant notes in the home's top row before Copilot settings, opening the Relevant Notes pane, adding notes to the chat and keeping its list inside the home (https://github.com/Brevilabs/obsidian-copilot-private/issues/1139)", () => {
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
      expect(
        props?.container?.contains(screen.getByRole("button", { name: "Copilot settings" }))
      ).toBe(true);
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

    it(`stacks the greeting What can I do for you?, the teammate and project pickers, the input, the chats and All chats in that order, with or without teammates (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      mockTeammates = WITH_TEAMMATES;
      renderHome(false);
      const inOrder = [
        screen.getByText("What can I do for you?"),
        screen.getByRole("button", { name: "Maya" }),
        screen.getByTestId("composer"),
        screen.getByRole("button", { name: /Launch plan/ }),
        allChatsLink(),
      ];

      inOrder.slice(1).forEach((element, index) => {
        expect(
          inOrder[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      });
      expect(chatViewProps().startScreen).toBeUndefined();
    });

    it("gives the chat view the picked teammate, the profile and no chat history controls", () => {
      renderHome(true);

      expect(chatViewProps()).toMatchObject({
        teammates: NO_TEAMMATES,
        history: { ...HISTORY, setActiveChatArchived: expect.any(Function) },
        openProfile: mockOpenProfile,
      });
      expect(chatViewProps().controls).not.toHaveProperty("chatHistoryItems");
      expect(chatViewProps().controls).not.toHaveProperty("onLoadChat");
    });

    it(`ends the chat controls 8 px in from the pane's right edge, in line with the input, as board Ver2A-Chat-Project draws them (${ISSUE_1137})`, () => {
      renderHome(true);

      expect(chatViewProps().controls?.className).toBe("tw-pr-2");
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
        container: expect.anything() as HTMLElement,
      });
      expect(mockUseTeammates).toHaveBeenLastCalledWith(
        expect.anything(),
        undefined,
        { sessionId: "session-1", chatInputId: "input-1", isLanding: true },
        { keepTeammatePicked: true }
      );
    });

    it(`puts the project picker at the right end of the line above the input, after the teammate button, naming the project the next chat starts in, which the input's hint names too (${ISSUE_1137})`, () => {
      mockTeammates = WITH_TEAMMATES;
      mockNewChatProjectId = "fall-launch";
      renderHome(false);

      const teammate = screen.getByRole("button", { name: "Maya" });
      const project = screen.getByRole("button", { name: "Project picker" });
      expect(teammate.parentElement).toBe(project.parentElement);
      expect(
        teammate.compareDocumentPosition(project) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(mockProjectPicker).toHaveBeenLastCalledWith({
        projects: [FALL_LAUNCH],
        projectId: "fall-launch",
        onPick: mockPickProject,
        focusInput: expect.any(Function) as () => void,
        container: expect.anything() as HTMLElement,
      });
      expect(mockUseNewChatProject).toHaveBeenLastCalledWith(expect.anything(), {
        sessionId: "session-1",
        chatInputId: "input-1",
        isLanding: true,
      });
      expect(chatViewProps().hintProjectName).toBe("Fall launch");
    });

    it(`names no project in the input's hint with No project picked, nor inside a chat (${ISSUE_1137})`, () => {
      renderHome(false);
      expect(chatViewProps().hintProjectName).toBeUndefined();
      cleanup();

      mockNewChatProjectId = "fall-launch";
      renderHome(true, "fall-launch");
      expect(chatViewProps().hintProjectName).toBeUndefined();
    });

    it(`gives a chat in a project its project's button and list beside the chat controls, with the chat's messages, and none to a chat without a project (${ISSUE_1137})`, () => {
      const messages = [{ id: "m1" }] as unknown as Parameters<
        NonNullable<AgentChatViewProps["projectControl"]>
      >[0];
      renderHome(true, "fall-launch");

      render(<>{chatViewProps().projectControl?.(messages)}</>);

      expect(mockChatProject).toHaveBeenLastCalledWith({
        project: FALL_LAUNCH,
        messages,
        container: expect.anything() as HTMLElement,
      });
      cleanup();

      renderHome(true);
      expect(chatViewProps().projectControl).toBeUndefined();
    });

    it(`lists the same chats with any project or No project picked for the next chat (${ISSUE_1137})`, () => {
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/launch.md", title: "Launch plan", projectId: "fall-launch" }),
        listedChat({ id: "chats/reading.md", title: "Reading list" }),
      ];
      const listed = () =>
        screen
          .getAllByRole("button", { name: /Launch plan|Reading list/ })
          .map((card) => card.textContent);
      mockNewChatProjectId = "fall-launch";
      renderHome(false, "fall-launch");
      const inProject = listed();
      cleanup();

      mockNewChatProjectId = "global";
      renderHome(false);

      expect(listed()).toEqual(inProject);
      expect(inProject).toHaveLength(2);
    });

    it(`greets with What can I do for you? with or without teammates (${ISSUE})`, () => {
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      cleanup();

      mockTeammates = WITH_TEAMMATES;
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
    });

    it(`lists every chat of every project and teammate, archived projects' chats included, whichever teammate and project are picked (${ISSUE_1134})`, () => {
      mockTeammates = {
        ...WITH_TEAMMATES,
        agents: [{ slug: "maya", name: "Maya", faceSrc: "app://maya" }],
      } as unknown as typeof WITH_TEAMMATES;
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/launch.md", title: "Launch plan", projectId: "fall-launch" }),
        listedChat({ id: "chats/old.md", title: "Old trip notes", projectId: "archived" }),
        listedChat({ id: "chats/maya.md", title: "Reading list", agent: "maya" }),
      ];

      renderHome(false, "fall-launch");

      expect(mockUseHistory).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.anything(),
        EVERY_CHAT_SCOPE
      );
      expect(screen.getByLabelText("Project: Fall launch")).toBeTruthy();
      expect(screen.getByLabelText("Project: Old trip")).toBeTruthy();
      expect(screen.getByRole("img", { hidden: true, name: "" }).getAttribute("src")).toBe(
        "app://maya"
      );
      fireEvent.click(screen.getByRole("button", { name: /Old trip notes/ }));
      expect(mockOpenChat).toHaveBeenCalledWith("chats/old.md");
    });

    it(`puts the keyboard in the input once a chat opened from the list shows, and leaves it alone when another chat shows on its own, as one restored at startup (${ISSUE_1134})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      const { showChat } = renderHome(false);

      showChat("restored-session");
      expect(mockFocusInput).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: /Launch plan/ }));
      expect(mockOpenChat).toHaveBeenCalledWith("chats/launch.md");
      expect(mockFocusInput).not.toHaveBeenCalled();
      showChat("launch-session");
      expect(mockFocusInput).toHaveBeenCalledTimes(1);
    });

    it(`draws the greeting, the pickers and the input but no chats until the chats are known, so a new user never sees a list flash up (${ISSUE_1134})`, () => {
      HISTORY.historyLoaded = false;
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      const { rerender } = renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Maya" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Launch plan/ })).toBeNull();
      expect(screen.queryByRole("button", { name: "All chats" })).toBeNull();

      HISTORY.historyLoaded = true;
      rerender(false);
      expect(screen.getByRole("button", { name: /Launch plan/ })).toBeTruthy();
    });

    it(`greets and lists nothing on a home with no chats, with no All chats link or History row even with an archived project (${ISSUE_1146})`, () => {
      mockArchivedProjects = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Archive chat" })).toBeNull();
      expect(screen.queryByRole("button", { name: "All chats" })).toBeNull();
      expect(screen.queryByRole("button", { name: "History" })).toBeNull();
    });

    it(`puts History in All chats right after the last chat, outside the scrolling list, so it follows the chats when they fit and stays in view at the bottom while the chats above it scroll and load in steps (${ISSUE_1134})`, () => {
      HISTORY.chatHistoryItems = Array.from({ length: 60 }, (_, i) =>
        listedChat({ id: `chats/${i}.md`, title: `Chat ${i}` })
      );
      const { container } = renderHome(false);
      openAllChats();
      const list = container.querySelector<HTMLElement>("[data-recent-chat-list]")!;
      const historyRow = screen.getByRole("button", { name: "History" });

      expect(list.nextElementSibling).toBe(historyRow);
      expect(list.className).toContain("tw-flex-initial");
      expect(list.className).toContain("tw-min-h-0");
      expect(historyRow.className).toContain("tw-shrink-0");
      expect(screen.getAllByRole("button", { name: /^Chat \d+/ })).toHaveLength(50);

      act(() => reachListEnd());

      expect(screen.getAllByRole("button", { name: /^Chat \d+/ })).toHaveLength(60);
      expect(list.nextElementSibling).toBe(historyRow);
    });

    it(`opens History in the place of All chats' list with every archived project and chat, whichever teammate and project are picked, and unarchives from there (${ISSUE_1134})`, () => {
      mockTeammates = WITH_TEAMMATES;
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
        listedChat({ id: "chats/coco.md", title: "Tagline options", agent: "coco", archivedAt: 1 }),
      ];
      mockArchivedProjects = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
      renderHome(false, "fall-launch");

      openHistory();

      expect(
        screen.getByRole("button", { name: /Launch plan/ }).closest(".tw-invisible")
      ).not.toBeNull();
      expect(screen.getByText("Spring campaign")).toBeTruthy();
      const [projectUnarchive, chatUnarchive] = screen.getAllByRole("button", {
        name: "Unarchive",
      });
      fireEvent.click(chatUnarchive);
      fireEvent.click(projectUnarchive);
      expect(HISTORY.setChatArchived).toHaveBeenCalledWith("chats/old.md", false);
      expect(mockSetProjectArchived).toHaveBeenCalledWith("spring", false);
      fireEvent.click(screen.getByRole("button", { name: /Tagline options/ }));
      expect(mockOpenChat).toHaveBeenCalledWith("chats/coco.md");
    });

    it(`bounds the teammate and project lists above the input by the home, so a pane split top and bottom never shows them over the other pane (${ISSUE_1140})`, () => {
      mockTeammates = WITH_TEAMMATES;
      renderHome(false);

      const settings = screen.getByRole("button", { name: "Copilot settings" });
      expect(mockTeammatePicker.mock.lastCall?.[0].container?.contains(settings)).toBe(true);
      expect(mockProjectPicker.mock.lastCall?.[0].container?.contains(settings)).toBe(true);
    });

    it(`lists each chat in All chats on one line with no preview and draws History as a 30px row once the pane is shorter than 600px, as in a sidebar split top and bottom, and goes back to cards once it is 600px or taller (${ISSUE_1140})`, () => {
      HISTORY.chatHistoryItems = [
        listedChat({
          id: "chats/launch.md",
          title: "Launch plan",
          reply: { kind: "reply", text: "Three dates moved.", images: [] },
        }),
      ];
      renderHome(false);
      openAllChats();
      const historyRow = () => screen.getByRole("button", { name: "History" });
      expect(screen.getByText("Three dates moved.")).toBeTruthy();
      expect(historyRow().className).toContain("tw-p-2");

      resizePane(599);
      expect(screen.queryByText("Three dates moved.")).toBeNull();
      expect(screen.getByRole("button", { name: /Launch plan/ }).className).toContain(
        "tw-h-[30px]"
      );
      expect(historyRow().className).toContain("tw-h-[30px]");

      resizePane(600);
      expect(screen.getByText("Three dates moved.")).toBeTruthy();
      expect(historyRow().className).not.toContain("tw-h-[30px]");
    });

    it(`tells a teammate's profile that the chats its delete archives are found under History (${ISSUE_1134})`, () => {
      renderHome(false);

      expect(mockProfileOptions).toHaveBeenCalledWith(
        expect.objectContaining({ archivedPlace: "History" })
      );
    });

    it(`greets with the All chats link and no chat when every chat is archived, and All chats holds History as its one row (${ISSUE_1146})`, () => {
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "History" })).toBeNull();
      expect(screen.queryByText("Old trip notes")).toBeNull();
      expect(screen.queryByRole("button", { name: "Archive chat" })).toBeNull();

      openAllChats();
      expect(screen.getByRole("button", { name: "History" })).toBeTruthy();
      expect(screen.queryByText("Old trip notes")).toBeNull();
    });

    it(`lists on the home the chats that need the user with their replies, then the chats with a message in the last 48 hours, filling up to four with the latest older chats, while All chats lists every one (${ISSUE_1146})`, () => {
      mockQuietMs = Infinity;
      const DAY = 24 * HOUR;
      HISTORY.chatHistoryItems = [
        listedChat({
          ...repliedChat("chats/waiting.md", "Reply waiting", NOW - 5 * DAY),
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
        repliedChat("chats/fresh.md", "Launch plan", NOW - HOUR),
        repliedChat("chats/three.md", "Three days", NOW - 3 * DAY),
        repliedChat("chats/four.md", "Four days", NOW - 4 * DAY),
        repliedChat("chats/five.md", "Five days", NOW - 5 * DAY - HOUR),
      ];
      renderHome(false);
      const listed = () =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-recent-chat-card]")).map(
          (card) => card.dataset.recentChatCard
        );

      expect(screen.getByText("Two headlines.")).toBeTruthy();
      expect(listed()).toEqual([
        "chats/waiting.md",
        "chats/fresh.md",
        "chats/three.md",
        "chats/four.md",
      ]);

      openAllChats();
      expect(listed()).toHaveLength(5);
    });

    it(`shows on the home only the chats that fit under the input, in priority order, so the home never scrolls, and lets more in as the pane grows (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = ["a", "b", "c", "d", "e"].map((id, index) =>
        repliedChat(`chats/${id}.md`, `Chat ${id}`, NOW - (index + 1) * HOUR)
      );
      const cards = () => Array.from(document.querySelectorAll("[data-recent-chat-card]"));
      const realRect = Element.prototype.getBoundingClientRect;
      Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
        configurable: true,
        get(this: HTMLElement) {
          return 500 + 100 * this.querySelectorAll("[data-recent-chat-card]").length;
        },
      });
      Element.prototype.getBoundingClientRect = function (this: Element) {
        const index = cards().indexOf(this);
        return index === -1
          ? realRect.call(this)
          : ({ top: 100 * index, bottom: 100 * (index + 1) } as DOMRect);
      };
      try {
        renderHome(false);
        expect(cards().map((card) => card.getAttribute("data-recent-chat-card"))).toEqual([
          "chats/a.md",
          "chats/b.md",
          "chats/c.md",
        ]);
        expect(allChatsLink()).toBeTruthy();

        resizePane(2000);
        expect(cards()).toHaveLength(5);
      } finally {
        Element.prototype.getBoundingClientRect = realRect;
        delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
      }
    });

    it(`gives the home's input 16px type in a box at least 128px tall with 12px corners on the page's background with a soft shadow, 84px in a pane shorter than 600px, and keeps a chat's input inset 8px from the pane's sides and bottom (${ISSUE_1146})`, () => {
      renderHome(false);
      const composer = () => screen.getByTestId("composer").className.split(" ");
      expect(composer()).toEqual(
        expect.arrayContaining([
          "[&_[contenteditable]]:tw-text-text",
          "[&>div]:tw-min-h-32",
          "[&>div]:tw-rounded-lg",
          "[&>div]:tw-bg-primary",
          "[&>div]:tw-shadow-[shadow:var(--shadow-s)]",
        ])
      );

      resizePane(414);
      expect(composer()).toContain("[&>div]:tw-min-h-[84px]");
      cleanup();

      renderHome(true);
      expect(chatViewProps().composerClassName).toBe("tw-mx-2 tw-mb-2");
    });

    it(`counts the chats that fit by their full-height rows once a short pane grows past 600px, so the taller rows never overflow the home (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = ["a", "b", "c", "d", "e"].map((id, index) =>
        repliedChat(`chats/${id}.md`, `Chat ${id}`, NOW - (index + 1) * HOUR)
      );
      const cards = () => Array.from(document.querySelectorAll("[data-recent-chat-card]"));
      const rowHeight = (card: Element) =>
        card.querySelector(":scope > button")!.className.split(" ").includes("tw-h-11") ? 100 : 50;
      const bottom = (index: number) =>
        cards()
          .slice(0, index + 1)
          .reduce((sum, card) => sum + rowHeight(card), 0);
      const realRect = Element.prototype.getBoundingClientRect;
      Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
        configurable: true,
        get(this: HTMLElement) {
          const inside = Array.from(this.querySelectorAll("[data-recent-chat-card]"));
          return 500 + inside.reduce((sum, card) => sum + rowHeight(card), 0);
        },
      });
      Element.prototype.getBoundingClientRect = function (this: Element) {
        const index = cards().indexOf(this);
        return index === -1
          ? realRect.call(this)
          : ({ top: bottom(index) - rowHeight(this), bottom: bottom(index) } as DOMRect);
      };
      try {
        paneHeight = 414;
        renderHome(false);
        resizePane(800);

        expect(cards()).toHaveLength(3);
      } finally {
        Element.prototype.getBoundingClientRect = realRect;
        delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
      }
    });

    it(`gives every chat one line and drops the greeting in a pane shorter than 600px (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [
        listedChat({
          ...repliedChat("chats/waiting.md", "Reply waiting", NOW - HOUR),
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
      ];
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.getByText("Two headlines.")).toBeTruthy();

      resizePane(414);

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(screen.queryByText("Two headlines.")).toBeNull();
      expect(screen.getByRole("button", { name: /Reply waiting/ })).toBeTruthy();
    });

    it(`takes a chat off the home once its last message turns 48 hours old while the home is open, and keeps it in All chats (${ISSUE_1146})`, () => {
      mockQuietMs = Infinity;
      HISTORY.chatHistoryItems = [
        ...["a", "b", "c", "d"].map((id) =>
          repliedChat(`chats/${id}.md`, `Chat ${id}`, NOW - HOUR)
        ),
        repliedChat("chats/turning.md", "Old budget", NOW - 48 * HOUR + 30_000),
      ];
      renderHome(false);
      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      expect(screen.queryByRole("button", { name: /Old budget/ })).toBeNull();
      openAllChats();
      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
    });

    it(`opens All chats in the home's place with the input hidden, and Back or Escape returns to the home with the keyboard on the All chats link (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      renderHome(false);
      expect(chatViewProps().composerClassName).not.toContain("tw-hidden");

      openAllChats();
      expect(document.activeElement).toBe(backButton());
      expect(chatViewProps().composerClassName).toContain("tw-hidden");
      expect(screen.queryByText("Maya")).toBeNull();

      leaveAllChats();
      expect(document.activeElement).toBe(allChatsLink());
      expect(chatViewProps().composerClassName).not.toContain("tw-hidden");

      openAllChats();
      fireEvent.keyDown(backButton(), { key: "Escape" });
      expect(document.activeElement).toBe(allChatsLink());
    });

    it(`lets the next chat by the rule take an archived chat's place on the home with the keyboard on it, and puts the keyboard on All chats once no chat is left to list (${ISSUE_1146})`, () => {
      mockQuietMs = Infinity;
      const chats = ["a", "b", "c", "d", "e"].map((id, index) =>
        repliedChat(`chats/${id}.md`, `Chat ${id}`, NOW - (index + 1) * 72 * HOUR)
      );
      HISTORY.chatHistoryItems = chats;
      const { rerender } = renderHome(false);
      expect(screen.queryByRole("button", { name: /Chat e/ })).toBeNull();
      screen.getByRole("button", { name: /Chat d/ }).focus();

      HISTORY.chatHistoryItems = chats.filter((item) => item.id !== "chats/d.md");
      HISTORY.archivedChatItems = [{ ...chats[3], archivedAt: NOW }];
      rerender(false);
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Chat e/ }));

      HISTORY.chatHistoryItems = [];
      HISTORY.archivedChatItems = chats.map((item) => ({ ...item, archivedAt: NOW }));
      rerender(false);
      expect(document.activeElement).toBe(allChatsLink());
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
    });

    it(`keeps the same input, hidden, while All chats is open, so a draft and its cursor are there on coming back (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      renderHome(false);
      const composer = screen.getByTestId("composer");

      openAllChats();
      expect(screen.getByTestId("composer")).toBe(composer);
      leaveAllChats();

      expect(screen.getByTestId("composer")).toBe(composer);
    });

    it(`comes back to the home, not All chats, after a chat opened from All chats (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      const { rerender } = renderHome(false);
      openAllChats();

      fireEvent.click(screen.getByRole("button", { name: /Launch plan/ }));
      rerender(true);
      rerender(false);

      expect(allChatsLink()).toBeTruthy();
      expect(screen.queryByRole("button", { name: "History" })).toBeNull();
    });

    it(`lists a chat whose last reply is 48 hours old under History with the chats archived by hand, and not in the list (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/fresh.md", "Launch plan", NOW - HOUR),
        repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR),
      ];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Tagline options", archivedAt: 1 }),
      ];
      renderHome(false);
      expect(screen.getByRole("button", { name: /Launch plan/ })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Old budget/ })).toBeNull();

      openHistory();

      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Tagline options/ })).toBeTruthy();
    });

    it(`unarchives a chat archived for its age from History (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR)];
      renderHome(false);
      openHistory();

      fireEvent.click(screen.getByRole("button", { name: "Unarchive" }));

      expect(HISTORY.setChatArchived).toHaveBeenCalledWith("chats/quiet.md", false);
    });

    it(`moves a chat to History once its last reply turns 48 hours old while the home is open, without reloading the list (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/fresh.md", "Launch plan", NOW - HOUR),
        repliedChat("chats/turning.md", "Old budget", NOW - 48 * HOUR + 30_000),
      ];
      renderHome(false);
      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      const loads = HISTORY.loadChatHistory.mock.calls.length;

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      expect(screen.queryByRole("button", { name: /Old budget/ })).toBeNull();
      expect(HISTORY.loadChatHistory.mock.calls.length).toBe(loads);
    });

    it(`shuts down the agent of every chat under History, archived by hand or for its age, and of no listed chat (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/fresh.md", "Launch plan", NOW - HOUR),
        repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR),
      ];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Tagline options", archivedAt: 1 }),
      ];

      renderHome(false);

      expect(mockShutDownChats).toHaveBeenLastCalledWith(
        new Set(["chats/hand.md", "chats/quiet.md"])
      );
    });

    it(`keeps a chat with a 72-hour-old reply listed, and its agent running, while it answers a message just sent in it (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR)];
      mockRunning = new Set(["chats/quiet.md"]);

      renderHome(false);

      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set());
    });

    it(`keeps the agent of a chat archived by hand running while it answers a message just sent in it, before the list learns the message unarchived it, so leaving at once cannot stop the reply (${ISSUE_1135})`, () => {
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Tagline options", archivedAt: 1 }),
      ];
      mockRunning = new Set(["chats/hand.md"]);

      renderHome(false);

      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set());
    });

    it(`keeps a chat whose note is in Obsidian's Bookmarks listed with a week-old reply, and its agent running, beside an unbookmarked one that ages out (${ISSUE_1135})`, () => {
      const { app } = makeBookmarksApp([chatBookmark(1_000)], {
        "chats/kept.md": 1_000,
        "chats/quiet.md": 2_000,
      });
      HISTORY.chatHistoryItems = [
        repliedChat("chats/kept.md", "Reading list", NOW - 7 * 24 * HOUR),
        repliedChat("chats/quiet.md", "Old budget", NOW - 7 * 24 * HOUR),
      ];

      renderHome(false, "global", app);

      expect(screen.getByRole("button", { name: /Reading list/ })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Old budget/ })).toBeNull();
      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set(["chats/quiet.md"]));
    });

    it(`ages out a bookmarked chat once its bookmark is removed in Obsidian's Bookmarks pane or the Bookmarks core plugin is turned off, and lists it again when either comes back (${ISSUE_1135})`, () => {
      const { app, bookmarks, setEnabled } = makeBookmarksApp([chatBookmark(1_000)], {
        "chats/kept.md": 1_000,
      });
      HISTORY.chatHistoryItems = [repliedChat("chats/kept.md", "Reading list", NOW - 72 * HOUR)];
      renderHome(false, "global", app);

      act(() => setEnabled(false));
      expect(screen.queryByRole("button", { name: /Reading list/ })).toBeNull();
      act(() => setEnabled(true));
      expect(screen.getByRole("button", { name: /Reading list/ })).toBeTruthy();

      act(() => bookmarks.removeItem(bookmarks.items[0]));
      expect(screen.queryByRole("button", { name: /Reading list/ })).toBeNull();
      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set(["chats/kept.md"]));
      act(() => bookmarks.addItem(chatBookmark(1_000)));
      expect(screen.getByRole("button", { name: /Reading list/ })).toBeTruthy();
    });

    it(`lists a bookmarked chat archived by hand under History and leaves its bookmark in place (${ISSUE_1135})`, () => {
      const { app, bookmarks } = makeBookmarksApp([chatBookmark(1_000)], {
        "chats/kept.md": 1_000,
      });
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/kept.md", title: "Reading list", archivedAt: NOW }),
      ];

      renderHome(false, "global", app);
      openHistory();

      expect(screen.getByRole("button", { name: /Reading list/ })).toBeTruthy();
      expect(bookmarks.items).toEqual([chatBookmark(1_000)]);
    });

    it(`archives no chat for its age with Auto-archive chats off, so a week-old chat is listed and its agent keeps running, while a chat archived by hand stays archived (${ISSUE_1135})`, () => {
      mockQuietMs = Infinity;
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 7 * 24 * HOUR)];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Tagline options", archivedAt: 1 }),
      ];

      renderHome(false);

      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set(["chats/hand.md"]));
    });

    it(`follows a new auto-archive duration at once, without reloading the list: 24 hours ages a chat that turned 25 hours quiet while the home was open and shuts its agent down, and 7 days brings it back (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/fresh.md", "Launch plan", NOW - HOUR),
        repliedChat("chats/day.md", "Old budget", NOW - 20 * HOUR),
      ];
      const { rerender } = renderHome(false);
      act(() => {
        jest.advanceTimersByTime(5 * HOUR);
      });
      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      const loads = HISTORY.loadChatHistory.mock.calls.length;

      mockQuietMs = 24 * HOUR;
      rerender(false);
      expect(screen.queryByRole("button", { name: /Old budget/ })).toBeNull();
      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set(["chats/day.md"]));

      mockQuietMs = 7 * 24 * HOUR;
      rerender(false);
      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      expect(HISTORY.loadChatHistory.mock.calls.length).toBe(loads);
    });

    it(`puts the cursor in the open chat's input after Unarchive inside it, whose button goes away with the banner, and leaves it after Archive chat (${ISSUE_1135})`, async () => {
      renderHome(true);
      const { setActiveChatArchived } = chatViewProps().history!;

      await act(() => setActiveChatArchived(true));
      expect(mockFocusInput).not.toHaveBeenCalled();
      await act(() => setActiveChatArchived(false));

      expect(HISTORY.setActiveChatArchived.mock.calls).toEqual([[true], [false]]);
      expect(mockFocusInput).toHaveBeenCalledTimes(1);
    });

    it(`tells the chat view which chats are archived, so a chat archived for its age says so inside it (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR)];

      renderHome(true);

      expect(chatViewProps().archivedChatIds).toEqual(new Set(["chats/quiet.md"]));
    });

    it(`shows the greeting with History as the one row once every chat has aged out (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR)];

      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Old budget/ })).toBeNull();
      openAllChats();
      expect(screen.getByRole("button", { name: "History" })).toBeTruthy();
    });

    it(`gives a chat a top bar with Back and the chat's title, and Back goes to the home the way New chat does (${ISSUE_1136})`, () => {
      renderHome(true);

      expect(screen.getByText("Pricing page copy")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Back" }));

      expect(mockStartNewChat).toHaveBeenCalledTimes(1);
    });

    it(`shows the title the chat is renamed to, and the chat's listed title until the chat has one of its own (${ISSUE_1136})`, () => {
      CHAT.label = null;
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/pricing.md", title: "Tighten the pricing page" }),
      ];
      renderHome(true);
      const barTitle = () =>
        screen.getByRole("button", { name: "Back" }).parentElement!.children[2].textContent;
      expect(barTitle()).toBe("Tighten the pricing page");

      CHAT.label = "Annual plan first";
      act(() => CHAT.onLabelChanged());

      expect(barTitle()).toBe("Annual plan first");
    });

    it(`opens the profile of the chat's teammate from its face, through the lock while teammates are locked (${ISSUE_1136})`, () => {
      mockTeammates = WITH_TEAMMATES;
      CHAT.agentSlug = "maya";
      const barFace = () =>
        within(screen.getByRole("button", { name: "Back" }).parentElement!).getByRole("button", {
          name: "Maya",
        });
      renderHome(true);

      fireEvent.click(barFace());
      expect(LOCKED_ROSTER.onOpen).toHaveBeenCalledWith("maya");

      cleanup();
      mockLockedRoster = undefined;
      renderHome(true);
      fireEvent.click(barFace());
      expect(mockOpenProfile).toHaveBeenCalledWith("maya");
    });

    it(`renames the open chat from More actions and puts the cursor back in its input once the dialog closes (${ISSUE_1136})`, () => {
      renderHome(true);

      act(() => chatViewProps().controls?.onRenameChat?.());
      const [, title, onRename, onClosed] = mockRenameModal.mock.lastCall as [
        unknown,
        string,
        (title: string) => Promise<void>,
        () => void,
      ];
      void onRename("Annual plan first");
      onClosed();

      expect(title).toBe("Pricing page copy");
      expect(mockRenameSession).toHaveBeenCalledWith("session-1", "Annual plan first");
      expect(mockFocusInput).toHaveBeenCalled();
    });

    it(`shuts down the open chat from More actions (${ISSUE_1136})`, () => {
      renderHome(true);

      chatViewProps().controls?.onShutDownChat?.();

      expect(HISTORY.closeSession).toHaveBeenCalledWith("chats/pricing.md");
    });

    const chatsButton = () => screen.getByRole("button", { name: /^Chats/ });
    const openChats = async () => {
      fireEvent.click(chatsButton());
      return within(await screen.findByRole("dialog"));
    };
    const closeChats = () => {
      fireEvent.keyDown(chatsButton(), { key: "Escape" });
      act(() => jest.runOnlyPendingTimers());
    };
    function listOtherChats(): void {
      CHAT.chatIds = ["chats/pricing.md"];
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/pricing.md", title: "Pricing page copy", needsAttention: true }),
        listedChat({ id: "chats/launch.md", title: "Launch plan", unread: true }),
        listedChat({ id: "chats/budget.md", title: "Q3 budget" }),
        listedChat({ id: "chats/notes.md", title: "Meeting notes" }),
        { ...repliedChat("chats/quiet.md", "Old roadmap", NOW - 72 * HOUR), unread: true },
        repliedChat("chats/answering.md", "Old pricing", NOW - 72 * HOUR),
      ];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Hand archived", unread: true }),
      ];
      mockWaiting = new Set(["chats/budget.md"]);
      mockRunning = new Set(["chats/answering.md"]);
    }

    it(`counts on Chats the other chats that need the user, never the open chat even when its last turn failed, nor a chat archived by hand or for its age (${ISSUE_1136})`, () => {
      listOtherChats();
      renderHome(true);

      expect(chatsButton().textContent).toBe("Chats2 need you");
    });

    it(`lists under Chats the other chats in the home's groups, without the open chat, archived chats or Archived, and keeps a chat answering a message listed whatever its age (${ISSUE_1136})`, async () => {
      listOtherChats();
      renderHome(true);

      const list = await openChats();

      expect(list.getByText("2 need you")).toBeTruthy();
      const titles = list
        .getAllByRole("button")
        .map((button) => button.textContent ?? "")
        .filter((text) => /Launch plan|Q3 budget|Meeting notes|Old pricing/.test(text));
      expect(titles).toHaveLength(4);
      expect(list.queryByText("Pricing page copy")).toBeNull();
      expect(list.queryByText("Old roadmap")).toBeNull();
      expect(list.queryByText("Hand archived")).toBeNull();
      expect(list.queryByRole("button", { name: "Archived" })).toBeNull();
      closeChats();
    });

    it(`lists the other chats under Chats on one line too in a pane shorter than 600px (${ISSUE_1140})`, async () => {
      listOtherChats();
      paneHeight = 400;
      renderHome(true);

      const list = await openChats();

      expect(list.getByRole("button", { name: /Launch plan/ }).className).toContain("tw-h-[30px]");
      closeChats();
    });

    it(`opens the chat chosen under Chats and closes the list (${ISSUE_1136})`, async () => {
      listOtherChats();
      renderHome(true);

      fireEvent.click((await openChats()).getByRole("button", { name: /Launch plan/ }));

      expect(mockOpenChat).toHaveBeenCalledWith("chats/launch.md");
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it(`closes the list when another chat opens in the view by any route other than the list, such as a command (${ISSUE_1136})`, async () => {
      listOtherChats();
      const { showChat } = renderHome(true);
      await openChats();

      CHAT.chatIds = ["chats/launch.md"];
      showChat("session-2");

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it(`shows no count on Chats and says No other chats when the open chat is the only listed one (${ISSUE_1136})`, async () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/pricing.md", title: "Pricing" })];
      renderHome(true);

      expect(chatsButton().textContent).toBe("Chats");
      expect((await openChats()).getByText("No other chats")).toBeTruthy();
      closeChats();
    });
    it(`counts and lists under Chats the chats the home lists, so a bookmarked chat with a week-old reply stays and a new auto-archive duration applies at once (${ISSUE_1136})`, async () => {
      const { app } = makeBookmarksApp([chatBookmark(1_000)], { "chats/kept.md": 1_000 });
      HISTORY.chatHistoryItems = [
        { ...repliedChat("chats/kept.md", "Reading list", NOW - 7 * 24 * HOUR), unread: true },
        { ...repliedChat("chats/day.md", "Old budget", NOW - 30 * HOUR), unread: true },
      ];
      const { rerender } = renderHome(true, "global", app);
      expect(chatsButton().textContent).toBe("Chats2 need you");

      mockQuietMs = 24 * HOUR;
      rerender(true);

      expect(chatsButton().textContent).toBe("Chats1 needs you");
      const list = await openChats();
      expect(list.getByText("Reading list")).toBeTruthy();
      expect(list.queryByText("Old budget")).toBeNull();
      closeChats();
    });

    const COCO_AND_MAYA = {
      selected: { slug: "maya", name: "Maya" },
      agents: [
        { slug: "coco", name: "Coco", faceSrc: "app://coco" },
        { slug: "maya", name: "Maya", faceSrc: "app://maya" },
      ],
      loaded: true,
    } as unknown as AgentChatViewProps["teammates"];
    function listTwoTeammatesChats(): void {
      mockTeammates = COCO_AND_MAYA;
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/cut.md", title: "What to cut", agent: "maya", unread: true }),
        listedChat({ id: "chats/draft.md", title: "Draft the announcement", agent: "coco" }),
        listedChat({ id: "chats/roadmap.md", title: "Q1 roadmap", agent: "maya" }),
        listedChat({ id: "chats/pricing-copy.md", title: "Pricing copy", agent: "coco" }),
      ];
      HISTORY.archivedChatItems = [
        listedChat({
          id: "chats/old-maya.md",
          title: "Old interview",
          agent: "maya",
          archivedAt: 1,
        }),
        listedChat({ id: "chats/old-coco.md", title: "Old tagline", agent: "coco", archivedAt: 1 }),
      ];
      mockArchivedProjects = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
      mockWaiting = new Set(["chats/draft.md"]);
    }
    function pickFilter(name: string): void {
      fireEvent.pointerDown(screen.getByRole("button", { name: "Filter chats" }), {
        button: 0,
        ctrlKey: false,
      });
      fireEvent.click(screen.getByRole("menuitemradio", { name }));
    }
    const ISSUE_1138 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1138";
    const listedTitles = () =>
      ["What to cut", "Draft the announcement", "Q1 roadmap", "Pricing copy"].filter(
        (title) => screen.queryByRole("button", { name: new RegExp(title) }) !== null
      );
    const filterIsBlue = () =>
      screen
        .getByRole("button", { name: "Filter chats" })
        .className.includes("tw-text-[color:var(--color-blue)]");

    it(`narrows the chats that need the user, the other chats and History in All chats to the filtered teammate (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      renderHome(false);
      openAllChats();
      expect(screen.getByText("2 need you")).toBeTruthy();

      pickFilter("Maya");

      expect(listedTitles()).toEqual(["What to cut", "Q1 roadmap"]);
      expect(screen.getByText("1 needs you")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "History" }));
      expect(screen.getByRole("button", { name: /Old interview/ })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Old tagline/ })).toBeNull();
      expect(screen.queryByText("Spring campaign")).toBeNull();
    });

    it(`keeps the filter when another teammate is picked above the input, and leaves the picked teammate and the next message's project alone (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      const { rerender } = renderHome(false, "fall-launch");
      openAllChats();

      pickFilter("Coco");

      expect(chatViewProps().teammates).toBe(COCO_AND_MAYA);
      expect(chatViewProps().project).toBe(FALL_LAUNCH);
      expect(mockTeammatePicker.mock.lastCall?.[0].teammates.selected?.slug).toBe("maya");
      mockTeammates = { ...COCO_AND_MAYA, selected: COCO_AND_MAYA.agents[0] };
      rerender(false);
      expect(listedTitles()).toEqual(["Draft the announcement", "Pricing copy"]);
      expect(filterIsBlue()).toBe(true);
    });

    it(`keeps History as the one row of All chats when the filter leaves no chat to list (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      renderHome(false);
      openAllChats();

      pickFilter("Fall launch");

      expect(listedTitles()).toEqual([]);
      expect(screen.getByRole("button", { name: "History" })).toBeTruthy();
      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(filterIsBlue()).toBe(true);
    });

    it(`keeps the filter on after the user opens a chat or sends a message and comes back, and never narrows the Chats list inside a chat (${ISSUE_1138})`, async () => {
      listTwoTeammatesChats();
      CHAT.chatIds = ["chats/other.md"];
      const { rerender } = renderHome(false);
      openAllChats();
      pickFilter("Maya");

      rerender(true);
      expect((await openChats()).getByRole("button", { name: /Pricing copy/ })).toBeTruthy();
      closeChats();

      rerender(false);
      openAllChats();
      expect(listedTitles()).toEqual(["What to cut", "Q1 roadmap"]);
      expect(filterIsBlue()).toBe(true);
    });

    it(`restores the filter saved for this vault when the home mounts again, as after a restart (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      renderHome(false);
      openAllChats();
      pickFilter("Maya");
      cleanup();

      renderHome(false);
      openAllChats();

      expect(listedTitles()).toEqual(["What to cut", "Q1 roadmap"]);
      expect(filterIsBlue()).toBe(true);
    });

    it(`keeps a saved teammate and project while their lists are still loading at startup, and drops a pick only once its loaded list lacks it (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      mockVaultStorage.set("copilot:home-chat-filter:v1", { teammate: "maya", project: "spring" });
      mockTeammates = { ...COCO_AND_MAYA, agents: [], loaded: false };
      mockProjectsLoaded = false;

      const { rerender } = renderHome(false);
      openAllChats();
      expect(listedTitles()).toEqual([]);
      expect(filterIsBlue()).toBe(true);

      mockTeammates = COCO_AND_MAYA;
      rerender(false);
      expect(listedTitles()).toEqual([]);

      mockProjectsLoaded = true;
      rerender(false);
      expect(listedTitles()).toEqual(["What to cut", "Q1 roadmap"]);
      expect(filterIsBlue()).toBe(true);
    });

    it(`lists the home by every chat whatever filter is saved, since the filter narrows only All chats (${ISSUE_1146})`, () => {
      listTwoTeammatesChats();
      mockVaultStorage.set("copilot:home-chat-filter:v1", { teammate: "maya", project: null });
      renderHome(false);

      expect(listedTitles()).toEqual([
        "What to cut",
        "Draft the announcement",
        "Q1 roadmap",
        "Pricing copy",
      ]);
      openAllChats();
      expect(listedTitles()).toEqual(["What to cut", "Q1 roadmap"]);
    });

    function listManyChats(): void {
      mockTeammates = COCO_AND_MAYA;
      HISTORY.chatHistoryItems = Array.from({ length: 200 }, (_, i) =>
        listedChat({
          id: `chats/many-${i}.md`,
          title: `Chat ${i}`,
          agent: i % 2 ? "coco" : "maya",
          lastAccessedAt: new Date(NOW - i * 60_000),
        })
      );
    }
    const homeList = () => document.querySelector("[data-recent-chat-list]") as HTMLElement;
    const mountedCards = () => homeList().querySelectorAll("[data-recent-chat-card]").length;

    it(`starts the list from its first step at the top when the filter changes, so a pick made deep in a long list mounts one step of chats instead of every step the last list had loaded (${ISSUE_1138})`, () => {
      listManyChats();
      renderHome(false);
      openAllChats();
      act(() => reachListEnd());
      act(() => reachListEnd());
      expect(mountedCards()).toBe(150);
      homeList().scrollTop = 4000;

      pickFilter("Maya");

      expect(mountedCards()).toBe(50);
      expect(homeList().scrollTop).toBe(0);
      expect(homeList().querySelector("[data-recent-chat-card]")?.textContent).toMatch(/^Chat 0/);
    });

    it(`keeps the list's loaded steps and place when a chat arrives, a reply lands or the saved filter is restored at startup, since only a change of the filter starts the list over (${ISSUE_1138})`, () => {
      listManyChats();
      mockVaultStorage.set("copilot:home-chat-filter:v1", { teammate: "maya", project: null });
      const { rerender } = renderHome(false);
      openAllChats();
      act(() => reachListEnd());
      const list = homeList();
      list.scrollTop = 1200;
      expect(mountedCards()).toBe(100);

      HISTORY.chatHistoryItems = [
        listedChat({
          id: "chats/new.md",
          title: "New chat",
          agent: "maya",
          lastAccessedAt: new Date(NOW),
        }),
        ...HISTORY.chatHistoryItems,
      ];
      mockRunning = new Set(["chats/many-0.md"]);
      rerender(false);

      expect(homeList()).toBe(list);
      expect(list.scrollTop).toBe(1200);
      expect(mountedCards()).toBe(100);
    });

    it("puts the cursor in the input when a teammate's profile closes on its own, as when the teammate is deleted from it, so the keyboard does not drop to the page, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      mockProfileAgent = { slug: "leo" };
      const { rerender } = renderHome(false);
      expect(mockFocusInput).not.toHaveBeenCalled();

      mockProfileAgent = null;
      rerender(false);

      expect(mockFocusInput).toHaveBeenCalledTimes(1);
    });

    it("floats the release update over the home, input included, and never over a chat", () => {
      const { rerender } = renderHome(false);
      expect(screen.getByRole("region", { name: "Release update" })).toBeTruthy();

      rerender(true);

      expect(screen.queryByRole("region", { name: "Release update" })).toBeNull();
    });
  });
});
