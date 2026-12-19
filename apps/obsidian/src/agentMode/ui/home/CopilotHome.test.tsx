import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { CopilotHome, type CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { AppContext, ChatViewEventTarget, EventTargetContext } from "@/context";
import { App } from "obsidian";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type { ChatReply } from "@/agentMode/session/types";
import type CopilotPlugin from "@/main";
import { useChatInput } from "@/context/ChatInputContext";
import { setSettings, useSettingsValue } from "@/settings/model";
import { CHAT_TABS_STORAGE_KEY } from "@/agentMode/ui/home/chatTabs";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React, { useEffect } from "react";

const mockFocusInput = jest.fn();
const mockStartNewChat = jest.fn(async () => {});
const mockChatView = jest.fn((props: Partial<AgentChatViewProps>) => (
  <div data-testid="chat-view">
    {props.manager?.getActiveSession()?.hasUserVisibleMessages() &&
      props.topBar?.(mockStartNewChat)}
    {props.aboveChat}
    {props.manager?.getActiveSession()?.hasUserVisibleMessages()
      ? null
      : props.renderStartScreen?.(
          <div data-testid="composer" className={props.composerClassName} />
        )}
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
const mockWatchChatPreview = jest.fn(
  (_id: string, _publish: (preview: ChatReply) => void) => () => {}
);
const OPEN_LOCKED = jest.fn();
let mockOpenLocked: typeof OPEN_LOCKED | undefined = OPEN_LOCKED;
const mockRenameModal = jest.fn();
jest.mock("@/agentMode/ui/RenameChatModal", () => ({
  RenameChatModal: jest.fn().mockImplementation((...args: unknown[]) => {
    mockRenameModal(...args);
    return { open: jest.fn() };
  }),
}));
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
    archivedProjects: [SPRING],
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
const mockOpenArchivedProjects = jest.fn(
  (..._args: Parameters<CopilotHomeFeatures["openArchivedProjects"]>) => {}
);
const ISSUE_1137 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";
let mockProfileAgent: { slug: string } | null = null;
let mockShowChatTabsOnboarding: ReturnType<CopilotHomeFeatures["useChatTabsOnboarding"]> = null;
const ISSUE_1164 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1164";
const CustomAgentsContext = React.createContext<AgentChatViewProps["customAgents"]>(undefined);
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const FALL_LAUNCH = { id: "fall-launch", name: "Fall launch" } as NonNullable<
  AgentChatViewProps["project"]
>;
const SPRING = { id: "spring", name: "Spring campaign" } as NonNullable<
  AgentChatViewProps["project"]
>;
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const FEATURES: CopilotHomeFeatures = {
  CustomAgentsProvider: CustomAgentsContext.Provider,
  useTeammates: (...args) => mockUseTeammates(...args),
  useProfile: () => ({
    agent: mockProfileAgent,
    open: mockOpenProfile,
    openChat: mockOpenChat,
    cover: (chat) => chat,
    openLocked: mockOpenLocked,
  }),
  TeammatePicker: (props) => mockTeammatePicker(props),
  ProjectPicker: (props) => mockProjectPicker(props),
  useNewChatProject: (...args) => mockUseNewChatProject(...args),
  ChatProject: (props) => mockChatProject(props),
  openArchivedProjects: (...args) => mockOpenArchivedProjects(...args),
  ReleaseUpdate: ({ visible }) => (visible ? <section aria-label="Release update" /> : null),
  teammateTitle: (teammate) => teammate.title,
  useProject: (projectId) =>
    projectId === "fall-launch"
      ? { project: FALL_LAUNCH, folderPath: "copilot/projects/fall-launch" }
      : { project: undefined, folderPath: undefined },
  useProjectNames: () => ({ "fall-launch": "Fall launch", archived: "Old trip" }),
  useTabManagement: () => useSettingsValue().enableTabManagement,
  useChatTabsOnboarding: () => mockShowChatTabsOnboarding,
};
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const HISTORY: {
  chatHistoryItems: ChatHistoryItem[];
  archivedChatItems: ChatHistoryItem[];
  historyLoaded: boolean;
  loadChatHistory: jest.Mock;
  setChatArchived: jest.Mock;
  closeSession: jest.Mock;
  setActiveChatArchived: jest.Mock;
  updateChatTitle: jest.Mock;
} = {
  chatHistoryItems: [],
  archivedChatItems: [],
  historyLoaded: true,
  loadChatHistory: jest.fn(async () => {}),
  setChatArchived: jest.fn(async (_id: string, _archived: boolean) => {}),
  closeSession: jest.fn(async (_id: string) => {}),
  setActiveChatArchived: jest.fn(async (_archived: boolean) => {}),
  updateChatTitle: jest.fn(async (_id: string, _title: string) => {}),
};
jest.mock("@/agentMode/ui/hooks/useAgentHistoryControls", () => ({
  useAgentHistoryControls: () => HISTORY,
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const mockRelevantNotes = jest.fn(
  (_props: {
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
  activeChatHasMessages?: boolean,
  sessionId = "session-1"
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
    getSession: (id: string) => (id === "closed-session" ? null : session),
    getActiveSession: () =>
      activeChatHasMessages === undefined
        ? session
        : { ...session, hasUserVisibleMessages: () => activeChatHasMessages },
    renameSession: mockRenameSession,
    getSessions: () => mockLiveSessions,
    getSessionChatIds: (id: string) =>
      mockLiveSessions.find((live) => live.internalId === id)?.chatIds ?? CHAT.chatIds,
    watchChatPreview: mockWatchChatPreview,
    getActiveProjectId: () => projectId,
    subscribe: () => () => {},
    getHistoryRevision: () => 0,
    getOpenChatIds: () => mockOpenChatIds,
    getRunningChatIds: () => mockRunning,
    getWaitingChatIds: () => mockWaiting,
    getAttentionChatIds: () => mockWaiting,
    shutDownChats: mockShutDownChats,
  } as unknown as AgentSessionManager;
  const plugin = {
    app: Object.assign({ metadataCache: { on: () => ({}), offref: () => {} } }, VAULT_STORAGE),
    manifest: { version: "4.1.2" },
    openCopilotSettings: jest.fn(),
    openCopilotSearch: jest.fn(async () => {}),
    activateRelevantNotesView: jest.fn(() => Promise.resolve(null)),
    addNoteToActiveChat: jest.fn(() => Promise.resolve()),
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
  const { rerender, container } = render(<CopilotHome {...props} />, { wrapper: AppProvider });
  return {
    container,
    plugin,
    rerender: (next: boolean) => {
      hasMessages = next;
      rerender(<CopilotHome {...props} />);
    },
    showChat: (sessionId: string, next = hasMessages) => {
      hasMessages = next;
      rerender(<CopilotHome {...props} sessionId={sessionId} />);
    },
  };
}

function chatViewProps(): Partial<AgentChatViewProps> {
  return mockChatView.mock.lastCall?.[0] ?? {};
}

const NO_IDS: ReadonlySet<string> = new Set();
let mockRunning = NO_IDS;
let mockOpenChatIds = NO_IDS;
let mockLiveSessions: {
  internalId: string;
  backendId: string;
  agentSlug: string | null;
  chatIds: string[];
  getLabel: () => string | null;
}[] = [];
let mockWaiting = NO_IDS;
const mockShutDownChats = jest.fn(async (_ids: ReadonlySet<string>) => {});
const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const ISSUE_1136 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const ISSUE_1161 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1161";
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
const chatEvents = new ChatViewEventTarget();

function AppProvider({ children }: { children: React.ReactNode }) {
  return (
    <AppContext.Provider value={APP}>
      <EventTargetContext.Provider value={chatEvents}>{children}</EventTargetContext.Provider>
    </AppContext.Provider>
  );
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
const ISSUE_1162 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1162";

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

function openArchive() {
  openAllChats();
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
}

function leaveAllChats() {
  fireEvent.click(backButton());
}

function enableTabs(on: boolean) {
  act(() => setSettings({ enableTabManagement: on }));
}

function tabTitles(): (string | null)[] {
  return screen.queryAllByRole("tab").map((tab) => tab.textContent);
}

function selectedTabTitle(): string | null | undefined {
  return screen.queryAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true")
    ?.textContent;
}

function tabFor(title: string): HTMLElement {
  return screen.getByRole("tab", { name: title });
}

function visitChat(home: ReturnType<typeof renderHome>, sessionId: string, chatIds: string[]) {
  CHAT.chatIds = chatIds;
  home.showChat(sessionId, true);
}

const TAB_CHATS = ["A", "B", "C", "D"].map((title, i) =>
  repliedChat(`chats/${title.toLowerCase()}.md`, title, NOW - (i + 1) * HOUR)
);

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
    mockOpenLocked = OPEN_LOCKED;
    CHAT.label = "Pricing page copy";
    CHAT.agentSlug = null;
    CHAT.chatIds = ["chats/pricing.md"];
    HISTORY.chatHistoryItems = [];
    HISTORY.archivedChatItems = [];
    HISTORY.historyLoaded = true;
    mockRunning = NO_IDS;
    mockOpenChatIds = NO_IDS;
    mockLiveSessions = [];
    mockWaiting = NO_IDS;
    jest.useFakeTimers({ now: NOW });
    mockProfileAgent = null;
    mockShowChatTabsOnboarding = null;
  });

  afterEach(() => {
    act(() => setSettings({ enableTabManagement: false }));
    jest.useRealTimers();
    window.IntersectionObserver = RealIntersectionObserver;
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
  });

  describe("CopilotHome()", () => {
    it(`puts the chat pane's Copilot header across the home: the name Copilot, then Open Copilot search under the plain search icon, Relevant notes and Copilot settings, with no search field, no filter and no chat tabs (${ISSUE_1146})`, () => {
      const { plugin } = renderHome(false);

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(
        screen
          .getAllByRole("button")
          .slice(0, 3)
          .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      ).toEqual(["Open Copilot search", "Relevant notes", "Copilot settings"]);
      expect(
        screen
          .getByRole("button", { name: "Open Copilot search" })
          .querySelector("svg.lucide-search")
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Search chats" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Filter chats" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Open Copilot search" }));
      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(plugin.openCopilotSearch).toHaveBeenCalledTimes(1);
      expect(plugin.openCopilotSettings).toHaveBeenCalledWith(window);
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByRole("tablist")).toBeNull();
    });

    it("opens Copilot search on All from the home's search button and on Chats from Search chats on All chats (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/a.md", "A", NOW - HOUR)];
      const { plugin } = renderHome(false);

      fireEvent.click(screen.getByRole("button", { name: "Open Copilot search" }));
      openAllChats();
      fireEvent.click(screen.getByRole("button", { name: "Search chats" }));

      expect(jest.mocked(plugin.openCopilotSearch).mock.calls).toEqual([["all"], ["chats"]]);
    });

    it.each([
      ["All chats", openAllChats],
      ["Archive", openArchive],
    ])(
      "returns from %s to the home when a new chat is shown there, as New chat or a teammate or project picked in Copilot search does (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)",
      (_page, openPage) => {
        HISTORY.chatHistoryItems = [repliedChat("chats/a.md", "A", NOW - HOUR)];
        const { showChat } = renderHome(false);
        openPage();
        expect(
          screen.queryByRole("heading", { name: "All chats" }) ??
            screen.queryByRole("heading", { name: "Archive" })
        ).toBeTruthy();

        showChat("session-2");

        expect(screen.queryByRole("heading", { name: "All chats" })).toBeNull();
        expect(screen.queryByRole("heading", { name: "Archive" })).toBeNull();
        expect(screen.getByRole("button", { name: "Open Copilot search" })).toBeTruthy();
        expect(chatViewProps().sessionId).toBe("session-2");
      }
    );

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
      expect(screen.getByRole("button", { name: "Open Copilot search" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Search chats" })).toBeNull();

      rerender(true);
      expect(screen.queryByRole("button", { name: "Open Copilot search" })).toBeNull();
      expect(screen.queryByRole("heading", { name: "All chats" })).toBeNull();
    });

    it(`names the archived view Archive in the same header, keeping the search field and filter, and Back or Escape there returns to All chats with the keyboard on its archive row (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/a.md", "A", NOW - HOUR)];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      renderHome(false);

      openArchive();
      expect(screen.getByRole("heading", { name: "Archive" })).toBeTruthy();
      expect(document.activeElement).toBe(backButton());
      expect(screen.getByRole("button", { name: "Filter chats" })).toBeTruthy();
      fireEvent.click(backButton());
      expect(screen.getByRole("heading", { name: "All chats" })).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Archive" }));

      fireEvent.click(screen.getByRole("button", { name: "Archive" }));
      fireEvent.keyDown(screen.getByRole("button", { name: /Old trip notes/ }), { key: "Escape" });
      expect(screen.getByRole("heading", { name: "All chats" })).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Archive" }));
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

    it("starts a chat's messages 16px below its top bar, 12px of it above the first message's own margin, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1136", () => {
      renderHome(true);

      expect(chatViewProps().transcriptClassName).toBe("tw-pt-3");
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
        openLocked: OPEN_LOCKED,
        teammateTitle: FEATURES.teammateTitle,
        focusInput: expect.any(Function) as () => void,
        container: expect.anything() as HTMLElement,
      });
      expect(mockUseTeammates).toHaveBeenLastCalledWith(expect.anything(), undefined, {
        sessionId: "session-1",
        chatInputId: "input-1",
        isLanding: true,
      });
    });

    it(`puts the project picker at the right end of the line above the input, after the teammate button, naming the project the next chat starts in, which the input's hint names too, with the archived projects and the Archived projects dialog for its View archived (${ISSUE_1137})`, () => {
      mockTeammates = WITH_TEAMMATES;
      mockNewChatProjectId = "fall-launch";
      const { plugin } = renderHome(false);

      const teammate = screen.getByRole("button", { name: "Maya" });
      const project = screen.getByRole("button", { name: "Project picker" });
      expect(teammate.parentElement).toBe(project.parentElement);
      expect(
        teammate.compareDocumentPosition(project) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(mockProjectPicker).toHaveBeenLastCalledWith({
        projects: [FALL_LAUNCH],
        archivedProjects: [SPRING],
        projectId: "fall-launch",
        onPick: mockPickProject,
        focusInput: expect.any(Function) as () => void,
        container: expect.anything() as HTMLElement,
        onViewArchived: expect.any(Function) as () => void,
      });
      const onClosed = jest.fn();
      mockProjectPicker.mock.lastCall?.[0].onViewArchived(onClosed);
      expect(mockOpenArchivedProjects).toHaveBeenCalledWith(plugin.app, onClosed);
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

    it(`shows each Recent chat on the home as a card with its latest message, first from the saved preview and then from the chat as it changes, as Chats does (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)`, () => {
      HISTORY.chatHistoryItems = [
        {
          ...repliedChat("chats/a.md", "Chat a", NOW - HOUR),
          reply: { kind: "reply", text: "Older reply.", images: [] },
          lastMessage: { kind: "reply", text: "Can you shorten it?", images: [] },
        },
        {
          ...repliedChat("chats/b.md", "Chat b", NOW - 2 * HOUR),
          reply: { kind: "reply", text: "Here is the plan.", images: [] },
        },
      ];
      renderHome(false);
      const recent = () => screen.getByRole("region", { name: "Recent" });

      expect(within(recent()).getByText("Can you shorten it?")).toBeTruthy();
      expect(within(recent()).getByText("Here is the plan.")).toBeTruthy();
      expect(within(recent()).queryByText("Older reply.")).toBeNull();
      expect(new Set(mockWatchChatPreview.mock.calls.map(([id]) => id))).toEqual(
        new Set(["chats/a.md", "chats/b.md"])
      );

      const [, publish] = mockWatchChatPreview.mock.calls
        .filter(([id]) => id === "chats/a.md")
        .at(-1)!;
      act(() => publish({ kind: "reply", text: "Shortened to two lines.", images: [] }));

      expect(within(recent()).getByText("Shortened to two lines.")).toBeTruthy();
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

    it(`greets and lists nothing on a home with no chats, with no All chats link or Archive row (${ISSUE_1146})`, () => {
      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Archive chat" })).toBeNull();
      expect(screen.queryByRole("button", { name: "All chats" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
    });

    it(`puts Archive in All chats right after the last chat, outside the scrolling list, so it follows the chats when they fit and stays in view at the bottom while the chats above it scroll and load in steps (${ISSUE_1134})`, () => {
      HISTORY.chatHistoryItems = Array.from({ length: 60 }, (_, i) =>
        listedChat({ id: `chats/${i}.md`, title: `Chat ${i}` })
      );
      const { container } = renderHome(false);
      openAllChats();
      const list = container.querySelector<HTMLElement>("[data-recent-chat-list]")!;
      const archiveRow = screen.getByRole("button", { name: "Archive" });

      expect(list.nextElementSibling).toBe(archiveRow);
      expect(list.className).toContain("tw-flex-initial");
      expect(list.className).toContain("tw-min-h-0");
      expect(archiveRow.className).toContain("tw-shrink-0");
      expect(screen.getAllByRole("button", { name: /^Chat \d+/ })).toHaveLength(50);

      act(() => reachListEnd());

      expect(screen.getAllByRole("button", { name: /^Chat \d+/ })).toHaveLength(60);
      expect(list.nextElementSibling).toBe(archiveRow);
    });

    it(`opens Archive in the place of All chats' list with every archived chat, those of an archived project included, whichever teammate and project are picked, and unarchives a chat from there (${ISSUE_1134})`, async () => {
      mockTeammates = WITH_TEAMMATES;
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
        listedChat({ id: "chats/coco.md", title: "Tagline options", agent: "coco", archivedAt: 1 }),
        listedChat({
          id: "chats/spring.md",
          title: "Spring brief",
          projectId: "spring",
          archivedAt: 1,
        }),
      ];
      renderHome(false, "fall-launch");

      openArchive();

      expect(
        screen.getByRole("button", { name: /Launch plan/ }).closest(".tw-invisible")
      ).not.toBeNull();
      expect(screen.getByRole("button", { name: /Spring brief/ })).toBeTruthy();
      const unarchive = screen.getAllByRole("button", { name: "Unarchive" });
      expect(unarchive).toHaveLength(3);
      fireEvent.click(unarchive[0]);
      expect(HISTORY.setChatArchived).toHaveBeenCalledWith("chats/old.md", false);
      fireEvent.click(screen.getByRole("button", { name: /Tagline options/ }));
      expect(mockOpenChat).toHaveBeenCalledWith("chats/coco.md");
      await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);
    });

    it(`bounds the teammate and project lists above the input by the home, so a pane split top and bottom never shows them over the other pane (${ISSUE_1140})`, () => {
      mockTeammates = WITH_TEAMMATES;
      renderHome(false);

      const settings = screen.getByRole("button", { name: "Copilot settings" });
      expect(mockTeammatePicker.mock.lastCall?.[0].container?.contains(settings)).toBe(true);
      expect(mockProjectPicker.mock.lastCall?.[0].container?.contains(settings)).toBe(true);
    });

    it(`lists each chat in All chats on one line with no preview and draws Archive as a 30px row once the pane is shorter than 600px, as in a sidebar split top and bottom, and goes back to cards once it is 600px or taller (${ISSUE_1140})`, () => {
      HISTORY.chatHistoryItems = [
        listedChat({
          id: "chats/launch.md",
          title: "Launch plan",
          reply: { kind: "reply", text: "Three dates moved.", images: [] },
        }),
      ];
      renderHome(false);
      openAllChats();
      const archiveRow = () => screen.getByRole("button", { name: "Archive" });
      expect(screen.getByText("Three dates moved.")).toBeTruthy();
      expect(archiveRow().className).toContain("tw-p-2");

      resizePane(599);
      expect(screen.queryByText("Three dates moved.")).toBeNull();
      expect(screen.getByRole("button", { name: /Launch plan/ }).className).toContain(
        "tw-h-[30px]"
      );
      expect(archiveRow().className).toContain("tw-h-[30px]");

      resizePane(600);
      expect(screen.getByText("Three dates moved.")).toBeTruthy();
      expect(archiveRow().className).not.toContain("tw-h-[30px]");
    });

    it("reopens each saved chat from All chats after an update, including older chats absent from Recent (https://github.com/Brevilabs/obsidian-copilot-private/issues/1153)", () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/a.md", "Launch notes", NOW - HOUR),
        repliedChat("chats/b.md", "Reading list", NOW - 72 * HOUR),
        repliedChat("chats/c.md", "Garden plans", NOW - 120 * HOUR),
      ];

      for (const { id, title } of HISTORY.chatHistoryItems) {
        renderHome(false);
        fireEvent.click(allChatsLink());
        fireEvent.click(screen.getByRole("button", { name: new RegExp(title) }));
        expect(mockOpenChat).toHaveBeenLastCalledWith(id);
        cleanup();
      }
    });

    it(`greets with the All chats link and no chat when every chat is archived, and All chats holds Archive as its one row (${ISSUE_1146})`, () => {
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      renderHome(false);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
      expect(screen.queryByText("Old trip notes")).toBeNull();
      expect(screen.queryByRole("button", { name: "Archive chat" })).toBeNull();

      openAllChats();
      expect(screen.getByRole("button", { name: "Archive" })).toBeTruthy();
      expect(screen.queryByText("Old trip notes")).toBeNull();
    });

    it(`lists on the home the chats that need the user with their replies, then the chats with a message in the last 48 hours and no older one, while All chats lists every one (${ISSUE_1146})`, () => {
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
      expect(listed()).toEqual(["chats/waiting.md", "chats/fresh.md"]);

      openAllChats();
      expect(listed()).toHaveLength(5);
    });

    it(`lists every chat in play on the home however many there are, in an area that scrolls under the input with All chats fixed under it (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = Array.from({ length: 12 }, (_, index) =>
        repliedChat(`chats/${index}.md`, `Chat ${index}`, NOW - (index + 1) * HOUR)
      );
      renderHome(false);

      const cards = Array.from(document.querySelectorAll("[data-recent-chat-card]"));
      expect(cards).toHaveLength(12);
      const scroller = cards[0].closest(".tw-overflow-y-auto")!;
      expect(scroller.className.split(" ")).toContain("tw-min-h-0");
      expect(scroller.contains(allChatsLink())).toBe(false);
      expect(allChatsLink().closest(".tw-shrink-0")).not.toBeNull();
    });

    it(`gives the home's input 16px type in a box at least 128px tall with 12px corners on the page's background with a soft shadow, 84px with its hint on one line in a pane shorter than 600px, and keeps a chat's input inset 8px from the pane's sides and bottom (${ISSUE_1146})`, () => {
      renderHome(false);
      const composer = () => screen.getByTestId("composer").className.split(" ");
      expect(composer()).toEqual(
        expect.arrayContaining([
          "[&_[contenteditable]]:tw-text-text",
          "[&>div]:tw-min-h-32",
          "[&>div]:tw-rounded-lg",
          "[&>div]:tw-bg-primary",
          "[&>div]:[box-shadow:var(--shadow-s)]",
        ])
      );

      resizePane(414);
      expect(composer()).toContain("[&>div]:tw-min-h-[84px]");
      expect(composer()).toContain("[&_[contenteditable]~div]:tw-line-clamp-1");
      cleanup();

      renderHome(true);
      expect(chatViewProps().composerClassName).toBe("tw-mx-2 tw-mb-2");
    });

    it(`in a short pane, holds a long draft to 96px that scrolls inside the input, so the chats and All chats keep their room under it, while a tall pane keeps the input's own growth (${ISSUE_1146})`, () => {
      renderHome(false);
      const composer = () => screen.getByTestId("composer").className.split(" ");
      expect(composer().some((name) => name.startsWith("[&_[contenteditable]]:tw-max-h"))).toBe(
        false
      );

      resizePane(414);
      expect(composer()).toContain("[&_[contenteditable]]:tw-max-h-24");
    });

    it(`gives every chat, recent ones included, one line with its title alone and drops the greeting in a pane shorter than 600px (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [
        listedChat({
          ...repliedChat("chats/waiting.md", "Reply waiting", NOW - HOUR),
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
        listedChat({
          ...repliedChat("chats/read.md", "Roadmap", NOW - 2 * HOUR),
          reply: { kind: "reply", text: "Move search to Q2.", images: [] },
        }),
      ];
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(screen.getByText("Two headlines.")).toBeTruthy();
      expect(screen.getByText("Move search to Q2.")).toBeTruthy();

      resizePane(414);

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(screen.queryByText("Two headlines.")).toBeNull();
      expect(screen.queryByText("Move search to Q2.")).toBeNull();
      expect(screen.getByRole("button", { name: /Roadmap/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Reply waiting/ })).toBeTruthy();
    });

    it(`takes a chat off the home once its last message turns 48 hours old while the home is open, and keeps it in All chats (${ISSUE_1146})`, () => {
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

    it(`keeps Escape on the home's chats and the All chats link from Obsidian, which would hand the keyboard to the page, and stays on the home (${ISSUE_1146})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      renderHome(false);
      const obsidianKeys = jest.fn();
      document.addEventListener("keydown", obsidianKeys);
      const card = screen.getByRole("button", { name: /Launch plan/ });
      const moreActions = screen.getByRole("button", { name: "More actions" });

      for (const control of [card, moreActions, allChatsLink()]) {
        control.focus();
        fireEvent.keyDown(control, { key: "Escape" });
      }
      document.removeEventListener("keydown", obsidianKeys);

      expect(obsidianKeys).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(allChatsLink());
      expect(screen.getByRole("button", { name: /Launch plan/ })).toBe(card);
    });

    it(`puts the keyboard on the next chat on the home when the focused one is archived, and on All chats once no chat is left to list (${ISSUE_1146})`, () => {
      const chats = ["a", "b", "c", "d", "e"].map((id, index) =>
        repliedChat(`chats/${id}.md`, `Chat ${id}`, NOW - (index + 1) * HOUR)
      );
      HISTORY.chatHistoryItems = chats;
      const { rerender } = renderHome(false);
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

    it(`comes back to the home, not All chats, after a chat opened from All chats (${ISSUE_1146})`, async () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      const { rerender, showChat } = renderHome(false);
      openAllChats();

      fireEvent.click(screen.getByRole("button", { name: /Launch plan/ }));
      showChat("session-2", true);
      await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);
      rerender(false);

      expect(allChatsLink()).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
    });

    it(`archives no chat for its age: chats whose last reply is a minute short of 48 hours, 3 days and 30 days old stay on the home or in All chats, no agent is shut down, and a request waited on for 30 days stays (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/day.md", "Launch plan", NOW - 48 * HOUR + 60_000),
        repliedChat("chats/old.md", "Old budget", NOW - 72 * HOUR),
        repliedChat("chats/waiting.md", "Vendor contract", NOW - 30 * 24 * HOUR),
      ];
      mockWaiting = new Set(["chats/waiting.md"]);
      renderHome(false);

      act(() => {
        jest.advanceTimersByTime(2 * 60_000);
      });

      expect(screen.getByRole("button", { name: /Vendor contract/ })).toBeTruthy();
      expect(screen.getByText("1 needs you")).toBeTruthy();
      openAllChats();
      expect(screen.getByRole("button", { name: /Launch plan/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set());
      expect(HISTORY.setChatArchived).not.toHaveBeenCalled();
    });

    it(`shuts down the agent of every chat archived by hand, and of no listed chat however old its last reply (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [
        repliedChat("chats/fresh.md", "Launch plan", NOW - HOUR),
        repliedChat("chats/old.md", "Old budget", NOW - 72 * HOUR),
      ];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Tagline options", archivedAt: 1 }),
      ];

      renderHome(false);

      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set(["chats/hand.md"]));
    });

    it(`keeps the agent of a chat archived by hand running while it answers a message just sent in it, before the list learns the message unarchived it, so leaving at once cannot stop the reply (${ISSUE_1135})`, () => {
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Tagline options", archivedAt: 1 }),
      ];
      mockRunning = new Set(["chats/hand.md"]);

      renderHome(false);

      expect(mockShutDownChats).toHaveBeenLastCalledWith(new Set());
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
      expect(OPEN_LOCKED).toHaveBeenCalledWith("maya");

      cleanup();
      mockOpenLocked = undefined;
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

    const navigationIssue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1161";

    it(`opens Chats from the keyboard with focus on its button and keeps it open on a second request (${navigationIssue})`, async () => {
      renderHome(true);
      expect(chatEvents.navigateChat?.("open", true)).toBe(true);
      expect(screen.queryByRole("dialog")).toBeNull();

      act(() => {
        chatEvents.navigateChat?.("open", false);
      });
      const list = await screen.findByRole("dialog");
      expect(document.activeElement).toBe(chatsButton());
      expect(within(list).getByRole("button", { name: "All chats" })).toBeTruthy();

      act(() => {
        chatEvents.navigateChat?.("open", false);
      });
      expect(screen.getByRole("dialog")).toBe(list);
      closeChats();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(mockOpenChat).not.toHaveBeenCalled();
    });

    it(`moves through the full chat order in both directions and stops at either end (${navigationIssue})`, async () => {
      HISTORY.chatHistoryItems = [
        repliedChat("old", "Trip", NOW - 240 * HOUR),
        listedChat({ id: "pin", pinnedAt: NOW }),
        repliedChat("recent", "Budget", NOW - HOUR),
        listedChat({ id: "waiting" }),
        repliedChat("older", "Offsite", NOW - 480 * HOUR),
      ];
      mockWaiting = new Set(["waiting"]);
      CHAT.chatIds = ["waiting"];
      const { showChat } = renderHome(true);
      expect(chatEvents.navigateChat?.("previous", false)).toBe(false);
      expect(chatEvents.navigateChat?.("next", true)).toBe(true);
      expect(mockOpenChat).not.toHaveBeenCalled();

      for (const id of ["pin", "recent", "old", "older"]) {
        expect(chatEvents.navigateChat?.("next", false)).toBe(true);
        expect(mockOpenChat).toHaveBeenLastCalledWith(id);
        await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);
        CHAT.chatIds = ["saved.md", id];
        showChat(id);
      }

      expect(chatEvents.navigateChat?.("next", true)).toBe(false);
      expect(chatEvents.navigateChat?.("next", false)).toBe(false);
      expect(mockOpenChat).toHaveBeenCalledTimes(4);
      expect(chatEvents.navigateChat?.("previous", false)).toBe(true);
      expect(mockOpenChat).toHaveBeenLastCalledWith("old");
      await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);
      expect(mockFocusInput).toHaveBeenCalledTimes(4);
    });

    function navigateFrom(start: string) {
      CHAT.chatIds = [start];
      const { showChat } = renderHome(true);
      const show = (id: string) => {
        CHAT.chatIds = [id];
        showChat(id, true);
      };
      const move = async (direction: "next" | "previous") => {
        const available = chatEvents.navigateChat?.(direction, true);
        expect(chatEvents.navigateChat?.(direction, false)).toBe(available);
        if (!available) return "stop";
        const id = mockOpenChat.mock.lastCall![0];
        CHAT.chatIds = [];
        showChat(id, false);
        await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);
        HISTORY.chatHistoryItems = HISTORY.chatHistoryItems.map((chat) =>
          chat.id === id ? { ...chat, unread: undefined, needsAttention: undefined } : chat
        );
        show(id);
        return id;
      };
      return { move, show };
    }

    it.each([
      ["A", "next", "previous", ["B", "C", "D", "stop", "C", "B", "A", "stop"]],
      ["D", "previous", "next", ["C", "B", "A", "stop", "B", "C", "D", "stop"]],
    ] as const)(
      `visits each chat once starting at %s and retraces the order when opening B marks it read (${navigationIssue})`,
      async (start, out, back, expected) => {
        mockWaiting = new Set(["A"]);
        HISTORY.chatHistoryItems = [
          repliedChat("A", "Waiting", NOW),
          { ...repliedChat("B", "Unread", NOW - 3 * HOUR), unread: true },
          repliedChat("C", "Budget", NOW - HOUR),
          repliedChat("D", "Trip", NOW - 2 * HOUR),
        ];
        const { move } = navigateFrom(start);
        const visits = [];
        for (const direction of [out, out, out, out, back, back, back, back]) {
          visits.push(await move(direction));
        }
        expect(visits).toEqual(expected);
      }
    );

    it(`still visits C when it needs attention while B is open (${navigationIssue})`, async () => {
      HISTORY.chatHistoryItems = ["A", "B", "C", "D"].map((id, i) =>
        repliedChat(id, id, NOW - i * HOUR)
      );
      const { move, show } = navigateFrom("A");
      expect(await move("next")).toBe("B");
      HISTORY.chatHistoryItems = HISTORY.chatHistoryItems.map((chat) =>
        chat.id === "C" ? { ...chat, needsAttention: true } : chat
      );
      show("B");
      expect([await move("next"), await move("next"), await move("next")]).toEqual([
        "C",
        "D",
        "stop",
      ]);
    });

    it(`resumes the live order after switching away and back outside the commands (${navigationIssue})`, async () => {
      HISTORY.chatHistoryItems = [
        repliedChat("A", "Budget", NOW),
        repliedChat("B", "Trip", NOW - HOUR),
        repliedChat("C", "Offsite", NOW - 2 * HOUR),
      ];
      const { move, show } = navigateFrom("A");
      expect(await move("next")).toBe("B");
      HISTORY.chatHistoryItems = HISTORY.chatHistoryItems.map((chat) =>
        chat.id === "C" ? { ...chat, unread: true } : chat
      );
      show("A");
      show("B");
      expect(await move("next")).toBe("stop");
      expect(await move("previous")).toBe("A");
      expect(await move("previous")).toBe("C");
    });

    it(`updates the neighbors when a chat is replaced and stops if the current chat disappears (${navigationIssue})`, async () => {
      const a = repliedChat("A", "Budget", NOW);
      const b = repliedChat("B", "Trip", NOW - HOUR);
      HISTORY.chatHistoryItems = [a, b, repliedChat("C", "Offsite", NOW - 2 * HOUR)];
      const { move, show } = navigateFrom("A");
      expect(await move("next")).toBe("B");
      HISTORY.chatHistoryItems = [a, b, repliedChat("D", "Lunch", NOW - 3 * HOUR)];
      show("B");
      expect(await move("next")).toBe("D");
      HISTORY.chatHistoryItems = [a, b];
      show("D");
      expect(await move("previous")).toBe("stop");
      expect(await move("next")).toBe("stop");
    });

    it.each([
      ["empty history", []],
      ["only the open chat", ["chats/pricing.md"]],
      ["missing current chat", ["other", "another"]],
    ] as const)(`keeps the chat in place with %s (${navigationIssue})`, (_, ids) => {
      HISTORY.chatHistoryItems = ids.map((id) => listedChat({ id }));
      renderHome(true);

      expect(chatEvents.navigateChat?.("next", false)).toBe(false);
      expect(chatEvents.navigateChat?.("previous", false)).toBe(false);
      expect(mockOpenChat).not.toHaveBeenCalled();
    });

    it(`ignores a move while another chat is loading in place of the displayed chat (${navigationIssue})`, () => {
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/pricing.md" }),
        listedChat({ id: "other" }),
      ];
      renderHome(true, "global", false);

      expect(chatEvents.navigateChat?.("next", false)).toBe(false);
      expect(mockOpenChat).not.toHaveBeenCalled();
    });

    it(`stops offering navigation when the user goes home (${navigationIssue})`, () => {
      HISTORY.chatHistoryItems = [listedChat({}), listedChat({ id: "another" })];
      CHAT.chatIds = ["chats/a.md"];
      const { rerender } = renderHome(true);
      expect(chatEvents.navigateChat?.("next", true)).toBe(true);

      rerender(false);
      expect(chatEvents.navigateChat).toBeUndefined();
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
      ];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/hand.md", title: "Hand archived", unread: true }),
      ];
      mockWaiting = new Set(["chats/budget.md"]);
    }

    it(`counts on Chats the other chats that need the user, never the open chat even when its last turn failed, nor a chat archived by hand (${ISSUE_1136})`, () => {
      listOtherChats();
      renderHome(true);

      expect(chatsButton().textContent).toBe("Chats2 need you");
    });

    it(`shows a spinner on Chats while another chat runs, never for the open chat's own reply, and lists the running chat with its spinner (${ISSUE_1136})`, async () => {
      CHAT.chatIds = ["chats/pricing.md"];
      HISTORY.chatHistoryItems = [
        listedChat({ id: "chats/pricing.md", title: "Pricing page copy" }),
        listedChat({ id: "chats/launch.md", title: "Launch plan" }),
      ];
      mockRunning = new Set(["chats/pricing.md"]);
      renderHome(true);
      expect(chatsButton().textContent).toBe("Chats");
      cleanup();

      mockRunning = new Set(["chats/pricing.md", "chats/launch.md"]);
      renderHome(true);
      expect(screen.getByRole("button", { name: "Chats responding" })).toBe(chatsButton());

      const list = await openChats();
      const launch = list.getByText("Launch plan").closest<HTMLElement>("[data-recent-chat-card]")!;
      expect(within(launch).getByText("Responding")).toBeTruthy();
      closeChats();
    });

    it(`keeps the current chat in its group while the Chats button counts only other chats and archived chats stay hidden (${ISSUE_1161})`, async () => {
      listOtherChats();
      HISTORY.chatHistoryItems.push(
        listedChat({ id: "chats/guide.md", title: "Interview guide", pinnedAt: NOW })
      );
      renderHome(true);

      const list = await openChats();

      const titles = (name: string) =>
        Array.from(
          list
            .getByRole("region", { name })
            .querySelectorAll("[data-recent-chat-card] > button .tw-truncate")
        ).map((title) => title.textContent);
      expect(titles("3 need you")).toEqual(["Pricing page copy", "Launch plan", "Q3 budget"]);
      expect(titles("Pinned")).toEqual(["Interview guide"]);
      expect(titles("Recent")).toEqual(["Meeting notes"]);
      expect(list.getAllByRole("button").at(-1)).toBe(
        list.getByRole("button", { name: "All chats" })
      );
      expect(list.getByRole("button", { current: true })).toBe(
        list.getByText("Pricing page copy").closest("button")
      );
      expect(chatsButton().textContent).toBe("Chats2 need you");
      expect(list.queryByText("Hand archived")).toBeNull();
      expect(list.queryByRole("button", { name: "Archive" })).toBeNull();
      closeChats();
    });

    it(`moves the current marker through three chats on repeated switches without changing their order or previews (${ISSUE_1161})`, async () => {
      const items = ["Pricing", "Launch", "Budget"].map((title, index) =>
        listedChat({
          id: `chats/${title.toLowerCase()}.md`,
          title,
          lastMessageAt: NOW - index * HOUR,
          reply: { kind: "reply", text: `${title} is ready.`, images: [] },
        })
      );
      HISTORY.chatHistoryItems = items;
      const { showChat } = renderHome(true);
      for (const [index, item] of items.entries()) {
        const list = await openChats();
        const recent = within(list.getByRole("region", { name: "Recent" }));
        expect(recent.getAllByText(/is ready\./).map((line) => line.textContent)).toEqual([
          "Pricing is ready.",
          "Launch is ready.",
          "Budget is ready.",
        ]);
        expect(list.getByRole("button", { current: true })).toBe(
          recent.getByText(item.title).closest("button")
        );
        const next = items[(index + 1) % items.length];
        fireEvent.click(recent.getByText(next.title));
        expect(mockOpenChat).toHaveBeenLastCalledWith(next.id);
        await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);
        CHAT.chatIds = [next.id];
        showChat(next.id);
        expect(screen.queryByRole("dialog")).toBeNull();
      }
    });

    it(`keeps chats needing the user compact below 600px (${ISSUE_1136})`, async () => {
      listOtherChats();
      paneHeight = 400;
      renderHome(true);

      const list = await openChats();

      expect(list.getByRole("button", { name: /Launch plan/ }).className).toContain("tw-h-9");
      closeChats();
    });

    function pageHeading(): HTMLElement | null {
      return screen.queryByRole("heading", { name: "All chats" });
    }

    function pageBack(): HTMLElement {
      return within(pageHeading()!.parentElement!).getByRole("button", { name: "Back" });
    }

    function page() {
      return within(pageHeading()!.parentElement!.parentElement!);
    }

    function chatHidden(chatView: HTMLElement): boolean {
      const cover = pageHeading()?.parentElement?.parentElement;
      return (
        !!cover?.className.includes("[&~*]:tw-invisible") &&
        !!cover.nextElementSibling?.contains(chatView)
      );
    }

    it(`opens All chats over the chat from the link under Chats with the keyboard on Back, and Back or Escape there returns to the same chat with the cursor in its input (${ISSUE_1136})`, async () => {
      listOtherChats();
      renderHome(true);
      const chatView = screen.getByTestId("chat-view");

      fireEvent.click((await openChats()).getByRole("button", { name: "All chats" }));

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(pageHeading()).toBeTruthy();
      expect(document.activeElement).toBe(pageBack());
      expect(page().getByRole("button", { name: "Search chats" })).toBeTruthy();
      expect(page().getByRole("button", { name: /Q3 budget/ })).toBeTruthy();
      expect(chatHidden(chatView)).toBe(true);

      fireEvent.click(pageBack());
      expect(pageHeading()).toBeNull();
      expect(screen.getByTestId("chat-view")).toBe(chatView);
      expect(chatHidden(chatView)).toBe(false);
      expect(mockFocusInput).toHaveBeenCalledTimes(1);

      fireEvent.click((await openChats()).getByRole("button", { name: "All chats" }));
      fireEvent.keyDown(pageBack(), { key: "Escape" });
      expect(pageHeading()).toBeNull();
      expect(mockFocusInput).toHaveBeenCalledTimes(2);
    });

    it(`shows the chat chosen in All chats opened from Chats in All chats' place once it opens (${ISSUE_1136})`, async () => {
      listOtherChats();
      renderHome(true);
      fireEvent.click((await openChats()).getByRole("button", { name: "All chats" }));

      fireEvent.click(page().getByRole("button", { name: /Q3 budget/ }));
      expect(mockOpenChat).toHaveBeenCalledWith("chats/budget.md");
      expect(pageHeading()).toBeTruthy();

      await act(() => mockOpenChat.mock.results.at(-1)!.value as Promise<void>);

      expect(pageHeading()).toBeNull();
    });

    async function openPageOverChat(name: "All chats" | "Archive") {
      fireEvent.click((await openChats()).getByRole("button", { name: "All chats" }));
      if (name === "Archive") fireEvent.click(page().getByRole("button", { name: "Archive" }));
      return () => screen.queryByRole("heading", { name });
    }

    it.each(["All chats", "Archive"] as const)(
      `keeps %s opened over a chat up while that chat stays open and its reply comes in, with Search chats opening Copilot search on Chats (${ISSUE_1136})`,
      async (name) => {
        listOtherChats();
        const { plugin, rerender } = renderHome(true);
        const heading = await openPageOverChat(name);

        rerender(true);

        expect(heading()).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        expect(jest.mocked(plugin.openCopilotSearch).mock.calls).toEqual([["chats"]]);
      }
    );

    it.each(["All chats", "Archive"] as const)(
      "lands on the home with the cursor in the input when a new chat is shown while %s covers a chat, as New chat or a teammate or project picked in Copilot search does (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)",
      async (name) => {
        listOtherChats();
        const { showChat } = renderHome(true);
        const heading = await openPageOverChat(name);
        mockFocusInput.mockClear();

        showChat("session-2", false);

        expect(heading()).toBeNull();
        expect(screen.getByRole("button", { name: "Open Copilot search" })).toBeTruthy();
        expect(chatViewProps().sessionId).toBe("session-2");
        expect(mockFocusInput).toHaveBeenCalledTimes(1);
        expect(document.activeElement).not.toBe(allChatsLink());
      }
    );

    it(`leaves the open chat active and in view under its Chats list and All chats, so Open Copilot search, which picks Chats while a chat is open, picks Chats there too (${ISSUE_1136})`, async () => {
      listOtherChats();
      renderHome(true);
      const chatView = screen.getByTestId("chat-view");

      await openChats();
      expect(chatViewProps().sessionId).toBe("session-1");
      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", { name: "All chats" })
      );

      expect(screen.getByTestId("chat-view")).toBe(chatView);
      expect(chatViewProps().sessionId).toBe("session-1");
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

    it(`recognizes the current chat by either ID and returns focus without reloading it when picked (${ISSUE_1161})`, async () => {
      CHAT.chatIds = ["chats/pricing.md", "copilot-agent-session://claude/pricing"];
      HISTORY.chatHistoryItems = [listedChat({ id: CHAT.chatIds[1], title: "Pricing" })];
      mockRunning = new Set(CHAT.chatIds);
      renderHome(true);

      expect(chatsButton().textContent).toBe("Chats");
      const list = await openChats();
      fireEvent.click(list.getByRole("button", { current: true, name: /Pricing.*Responding/ }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(mockOpenChat).not.toHaveBeenCalled();
      expect(mockFocusInput).toHaveBeenCalledTimes(1);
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

    it(`narrows the chats that need the user, the other chats and Archive in All chats to the filtered teammate (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      renderHome(false);
      openAllChats();
      expect(screen.getByText("2 need you")).toBeTruthy();

      pickFilter("Maya");

      expect(listedTitles()).toEqual(["What to cut", "Q1 roadmap"]);
      expect(screen.getByText("1 needs you")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Archive" }));
      expect(screen.getByRole("button", { name: /Old interview/ })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Old tagline/ })).toBeNull();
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

    it(`keeps Archive as the one row of All chats when the filter leaves no chat to list (${ISSUE_1138})`, () => {
      listTwoTeammatesChats();
      renderHome(false);
      openAllChats();

      pickFilter("Fall launch");

      expect(listedTitles()).toEqual([]);
      expect(screen.getByRole("button", { name: "Archive" })).toBeTruthy();
      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(filterIsBlue()).toBe(true);
    });

    it(`keeps the filter on after the user opens a chat or sends a message and comes back, and never narrows the Chats list inside a chat (${ISSUE_1138})`, async () => {
      listTwoTeammatesChats();
      CHAT.chatIds = ["chats/other.md"];
      const { rerender, showChat } = renderHome(false);
      openAllChats();
      pickFilter("Maya");

      showChat("session-2", true);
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

    it("shows the chat it is handed, and hands its teammate hook that chat, while the manager's next chat is still empty as it loads, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(true, "global", false);

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(mockUseTeammates.mock.lastCall?.[2]).toEqual({
        sessionId: "session-1",
        chatInputId: "input-1",
        isLanding: false,
      });
    });

    it("shows no home for a chat that closed before the view handed the home the next one, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(false, "global", false, "closed-session");

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(mockUseTeammates.mock.lastCall?.[2]).toEqual(
        expect.objectContaining({ sessionId: "closed-session", isLanding: false })
      );
    });

    it("floats the release update over the home, input included, and never over a chat", () => {
      const { rerender } = renderHome(false);
      expect(screen.getByRole("region", { name: "Release update" })).toBeTruthy();

      rerender(true);

      expect(screen.queryByRole("region", { name: "Release update" })).toBeNull();
    });

    it(`shows the chat tabs onboarding when the home shows, and not while a chat or All chats is open (${ISSUE_1164})`, () => {
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      const show = jest.fn();
      mockShowChatTabsOnboarding = show;
      const { rerender } = renderHome(true);
      expect(show).not.toHaveBeenCalled();

      rerender(false);
      expect(show).toHaveBeenCalledTimes(1);

      mockShowChatTabsOnboarding = null;
      rerender(false);
      openAllChats();
      expect(show).toHaveBeenCalledTimes(1);
    });

    describe("with Enable tab management", () => {
      let stripWidth: jest.SpyInstance;
      beforeEach(() => {
        CHAT.label = null;
        HISTORY.chatHistoryItems = TAB_CHATS;
        stripWidth = jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
      });
      afterEach(() => stripWidth.mockRestore());

      it(`shows no tab bar and keeps no tabs for chats visited while the setting is off, the default (${ISSUE_1162})`, () => {
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);

        expect(screen.queryByRole("tablist")).toBeNull();
        expect(mockVaultStorage.get(CHAT_TABS_STORAGE_KEY)).toBeUndefined();

        expect(screen.getByRole("button", { name: "Chats" })).toBeTruthy();
      });

      it(`puts the tab strip with its New chat button in place of a chat's header, and keeps the home's header with the strip below it, on the home and on All chats (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        const stripFollows = (header: HTMLElement) =>
          header.compareDocumentPosition(screen.getByRole("tablist")) &
          Node.DOCUMENT_POSITION_FOLLOWING;

        expect(tabTitles()).toEqual(["A"]);
        expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Chats" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "New chat" }));
        expect(mockStartNewChat).toHaveBeenCalledTimes(1);

        home.showChat("session-2", false);
        expect(stripFollows(screen.getByRole("button", { name: "Copilot settings" }))).toBeTruthy();
        expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();

        openAllChats();
        expect(stripFollows(screen.getByRole("heading", { name: "All chats" }))).toBeTruthy();
      });

      it(`opens a tab for each chat opened, selects the open chat's tab, and selects the existing tab instead of adding a second when a chat opens again (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);
        expect(tabTitles()).toEqual(["A", "B"]);
        expect(selectedTabTitle()).toBe("B");

        visitChat(home, "session-3", ["chats/a.md"]);

        expect(tabTitles()).toEqual(["A", "B"]);
        expect(selectedTabTitle()).toBe("A");
      });

      it(`keeps one tab for a chat whose note is saved after it opened, when the chat is known first by its agent's id and then also by its note (${ISSUE_1162})`, () => {
        enableTabs(true);
        HISTORY.chatHistoryItems = [
          { ...TAB_CHATS[0], backendId: "claude", sessionId: "s1" },
          TAB_CHATS[1],
        ];
        CHAT.chatIds = ["claude:s1"];
        const home = renderHome(true);
        visitChat(home, "session-1", ["chats/a.md", "claude:s1"]);
        visitChat(home, "session-2", ["chats/b.md"]);
        visitChat(home, "session-3", ["chats/a.md"]);

        expect(tabTitles()).toEqual(["A", "B"]);
        expect(mockVaultStorage.get(CHAT_TABS_STORAGE_KEY)).toEqual([
          ["claude:s1", "chats/a.md"],
          ["chats/b.md"],
        ]);
      });

      it(`keeps the A and B tabs while the setting is off and adds none for C visited meanwhile, so turning it back on while D is open shows A, B and D (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);

        enableTabs(false);
        expect(screen.queryByRole("tablist")).toBeNull();
        visitChat(home, "session-3", ["chats/c.md"]);
        visitChat(home, "session-4", ["chats/d.md"]);
        enableTabs(true);

        expect(tabTitles()).toEqual(["A", "B", "D"]);
        expect(selectedTabTitle()).toBe("D");
      });

      it(`starts a new chat from the chat header's New chat with tabs off and from the tab strip's with tabs on, and gives an empty new chat no tab however often it is started (${ISSUE_1162})`, () => {
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        fireEvent.click(screen.getByRole("button", { name: "New chat" }));
        expect(mockStartNewChat).toHaveBeenCalledTimes(1);

        enableTabs(true);
        visitChat(home, "session-2", ["chats/b.md"]);
        fireEvent.click(screen.getByRole("button", { name: "New chat" }));
        expect(mockStartNewChat).toHaveBeenCalledTimes(2);

        CHAT.chatIds = ["claude:empty-1"];
        home.showChat("session-new-1", false);
        CHAT.chatIds = ["claude:empty-2"];
        home.showChat("session-new-2", false);

        expect(tabTitles()).toEqual(["A", "B"]);
        expect(selectedTabTitle()).toBeUndefined();
        expect(screen.getByRole("button", { name: "Copilot settings" })).toBeTruthy();
      });

      it(`opens a tab's chat the way the Chats list does, and returns the cursor to the input when the open chat's own tab is chosen (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);
        mockFocusInput.mockClear();

        fireEvent.click(tabFor("A"));
        expect(mockOpenChat).toHaveBeenCalledWith("chats/a.md");

        mockOpenChat.mockClear();
        fireEvent.click(tabFor("B"));
        expect(mockOpenChat).not.toHaveBeenCalled();
        expect(mockFocusInput).toHaveBeenCalled();
      });

      it(`shows a responding chat's tab with the spinning icon and never stops, shuts down or deletes a chat when its tab closes or the tab bar is hidden (${ISSUE_1162})`, () => {
        enableTabs(true);
        mockRunning = new Set(["chats/a.md"]);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);
        expect(tabFor("A").querySelector(".tw-animate-spin")).not.toBeNull();

        fireEvent.click(within(tabFor("A")).getByRole("button", { name: "Close tab" }));
        enableTabs(false);
        enableTabs(true);

        expect(tabTitles()).toEqual(["B"]);
        expect(mockOpenChat).not.toHaveBeenCalled();
        expect(HISTORY.closeSession).not.toHaveBeenCalled();
        for (const [ids] of mockShutDownChats.mock.calls) expect(ids.has("chats/a.md")).toBe(false);
      });

      it(`opens the next tab's chat when the open chat's tab closes, or the one before it when it was the last tab (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);
        visitChat(home, "session-3", ["chats/c.md"]);

        fireEvent.click(within(tabFor("C")).getByRole("button", { name: "Close tab" }));

        expect(tabTitles()).toEqual(["A", "B"]);
        expect(mockOpenChat).toHaveBeenCalledWith("chats/b.md");
      });

      it(`goes back to the home, without stopping the chat, when the last tab closes (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        renderHome(true);

        fireEvent.click(within(tabFor("A")).getByRole("button", { name: "Close tab" }));

        expect(screen.queryByRole("tab")).toBeNull();
        expect(mockStartNewChat).toHaveBeenCalledTimes(1);
        expect(mockOpenChat).not.toHaveBeenCalled();
        expect(HISTORY.closeSession).not.toHaveBeenCalled();
      });

      it(`renames a tab's chat from right-click → Rename the way the home's chat cards do (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);

        fireEvent.contextMenu(tabFor("A"));
        fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
        const input = screen.getByDisplayValue("A");
        fireEvent.change(input, { target: { value: "Annual plan pricing" } });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(HISTORY.updateChatTitle).toHaveBeenCalledWith("chats/a.md", "Annual plan pricing");
      });

      it(`renames the open chat's tab through its live chat while the chat is not in history yet (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.label = "Draft pricing";
        CHAT.chatIds = ["chats/unsaved.md"];
        renderHome(true);

        fireEvent.contextMenu(tabFor("Draft pricing"));
        fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
        const input = screen.getByDisplayValue("Draft pricing");
        fireEvent.change(input, { target: { value: "Annual plan pricing" } });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(mockRenameSession).toHaveBeenCalledWith("session-1", "Annual plan pricing");
        expect(HISTORY.updateChatTitle).not.toHaveBeenCalled();
      });

      it(`gives a chat its tab back when it is reopened from the home after its tab was closed there (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        home.showChat("session-2", false);

        fireEvent.click(within(tabFor("A")).getByRole("button", { name: "Close tab" }));
        expect(screen.queryByRole("tab")).toBeNull();
        visitChat(home, "session-1", ["chats/a.md"]);

        expect(tabTitles()).toEqual(["A"]);
        expect(selectedTabTitle()).toBe("A");
      });

      describe(`a live chat not saved to history yet (${ISSUE_1162})`, () => {
        beforeEach(() => {
          enableTabs(true);
          mockLiveSessions = [
            {
              internalId: "session-live",
              backendId: "claude",
              agentSlug: null,
              chatIds: ["claude:live"],
              getLabel: () => "Draft pricing",
            },
          ];
          mockOpenChatIds = new Set(["claude:live"]);
          mockRunning = mockOpenChatIds;
        });

        it(`keeps its tab, title and spinning icon after the user switches to another chat, and opens it from the tab (${ISSUE_1162})`, () => {
          const home = renderHome(true, "global", undefined, "session-live");
          visitChat(home, "session-2", ["chats/b.md"]);

          expect(tabTitles()).toEqual(["Draft pricing", "B"]);
          expect(tabFor("Draft pricing").querySelector(".tw-animate-spin")).not.toBeNull();
          fireEvent.click(tabFor("Draft pricing"));
          expect(mockOpenChat).toHaveBeenCalledWith("claude:live");
        });

        it(`renames that chat, not the open one, from its tab's right-click → Rename (${ISSUE_1162})`, () => {
          const home = renderHome(true, "global", undefined, "session-live");
          visitChat(home, "session-2", ["chats/b.md"]);

          fireEvent.contextMenu(tabFor("Draft pricing"));
          fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
          const input = screen.getByDisplayValue("Draft pricing");
          fireEvent.change(input, { target: { value: "Annual plan pricing" } });
          fireEvent.keyDown(input, { key: "Enter" });

          expect(mockRenameSession).toHaveBeenCalledWith("session-live", "Annual plan pricing");
          expect(HISTORY.updateChatTitle).not.toHaveBeenCalled();
        });
      });

      it(`drops a deleted chat's tab (${ISSUE_1162})`, () => {
        enableTabs(true);
        CHAT.chatIds = ["chats/a.md"];
        const home = renderHome(true);
        visitChat(home, "session-2", ["chats/b.md"]);

        HISTORY.chatHistoryItems = TAB_CHATS.filter((item) => item.title !== "A");
        home.rerender(true);

        expect(tabTitles()).toEqual(["B"]);
        expect(mockVaultStorage.get(CHAT_TABS_STORAGE_KEY)).toEqual([["chats/b.md"]]);
      });
    });
  });
});
