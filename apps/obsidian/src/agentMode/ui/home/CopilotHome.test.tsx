import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { CopilotHome, type CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { AppContext } from "@/context";
import { App } from "obsidian";
import { EVERY_CHAT_SCOPE } from "@/agentMode/session/types";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type CopilotPlugin from "@/main";
import { useChatInput } from "@/context/ChatInputContext";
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
    {props.startScreen !== undefined && <div data-testid="start-screen-content" />}
    {props.startScreen}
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
const mockFaces = jest.fn((_props: React.ComponentProps<CopilotHomeFeatures["Faces"]>) => (
  <div role="group" aria-label="Row of faces" />
));
const CustomAgentsContext = React.createContext<AgentChatViewProps["customAgents"]>(undefined);
const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const FALL_LAUNCH = { id: "fall-launch", name: "Fall launch" } as AgentChatViewProps["project"];
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const FEATURES: CopilotHomeFeatures = {
  CustomAgentsProvider: CustomAgentsContext.Provider,
  useTeammates: (...args) => mockUseTeammates(...args),
  useProfile: () => ({
    open: mockOpenProfile,
    openChat: mockOpenChat,
    cover: (chat) => chat,
    lockedRoster: mockLockedRoster,
  }),
  Faces: (props) => mockFaces(props),
  ReleaseUpdate: ({ visible }) => (visible ? <section aria-label="Release update" /> : null),
  useProject: (projectId) =>
    projectId === "fall-launch"
      ? { project: FALL_LAUNCH, folderPath: "copilot/projects/fall-launch" }
      : { project: undefined, folderPath: undefined },
  useProjectNames: () => ({ "fall-launch": "Fall launch", archived: "Old trip" }),
  useArchivedProjects: () => mockArchivedProjects,
  teammateTitle: () => "Research partner",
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
    app,
    manifest: { version: "4.1.2" },
    openCopilotSearch: jest.fn(async () => {}),
    openCopilotSettings: jest.fn(),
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
  const { rerender } = render(<CopilotHome {...props} />, { wrapper: AppProvider });
  return {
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

class FakeResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

describe("CopilotHome", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTeammates = NO_TEAMMATES;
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
    (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    jest.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    jest.restoreAllMocks();
  });

  describe("CopilotHome()", () => {
    it("puts Copilot, Find notes with Copilot search and Copilot settings on the home's top line, with no chat tabs", () => {
      const { plugin } = renderHome(false);

      expect(screen.getByText("Copilot")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Find notes with Copilot search" }));
      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(plugin.openCopilotSearch).toHaveBeenCalled();
      expect(plugin.openCopilotSettings).toHaveBeenCalledWith(window);
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByRole("tablist")).toBeNull();
    });

    it("hands the chat view the home's content in place of the messages, so the first message keeps the input where it is, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      renderHome(false);

      expect(screen.getByTestId("start-screen-content")).toBeTruthy();
      expect(chatViewProps().renderStartScreen).toBeUndefined();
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

    it(`shows the row of faces on the home with the picked teammate, the profile and the lock, and keeps a teammate picked (${ISSUE})`, () => {
      mockTeammates = WITH_TEAMMATES;
      renderHome(false);

      expect(screen.getByRole("group", { name: "Row of faces" })).toBeTruthy();
      expect(mockFaces).toHaveBeenLastCalledWith({
        teammates: WITH_TEAMMATES,
        store: undefined,
        openProfile: mockOpenProfile,
        locked: LOCKED_ROSTER,
        large: false,
        chatsListed: false,
      });
      expect(mockUseTeammates).toHaveBeenLastCalledWith(
        expect.anything(),
        undefined,
        { sessionId: "session-1", chatInputId: "input-1", isLanding: true },
        { keepTeammatePicked: true }
      );
    });

    it(`greets a user with no teammates above the row of faces, and nobody once a teammate exists (${ISSUE})`, () => {
      renderHome(false);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      cleanup();

      mockTeammates = WITH_TEAMMATES;
      renderHome(false);
      expect(screen.queryByText("What can I do for you?")).toBeNull();
    });

    it(`asks the chat view to name Copilot in the input's hint while Copilot is picked (${ISSUE})`, () => {
      renderHome(false);

      expect(chatViewProps().hintNamesCopilot).toBe(true);
    });

    it(`lists every chat of every project and teammate, archived projects' chats included, whichever teammate and project are picked, and tells the row of faces chats are listed (${ISSUE_1134})`, () => {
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
        EVERY_CHAT_SCOPE,
        { keepChatOnBookmarkRemoval: true }
      );
      expect(screen.getByLabelText("Project: Fall launch")).toBeTruthy();
      expect(screen.getByLabelText("Project: Old trip")).toBeTruthy();
      expect(screen.getByRole("img", { hidden: true, name: "" }).getAttribute("src")).toBe(
        "app://maya"
      );
      expect(mockFaces).toHaveBeenLastCalledWith(expect.objectContaining({ chatsListed: true }));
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

    it(`draws nothing between the top line and the input until the chats are known, so neither a user with chats nor a new user sees the home change shape as it starts (${ISSUE_1134})`, () => {
      HISTORY.historyLoaded = false;
      const { rerender } = renderHome(false);
      expect(screen.getByRole("button", { name: "Copilot settings" })).toBeTruthy();
      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(screen.queryByRole("group", { name: "Row of faces" })).toBeNull();

      HISTORY.historyLoaded = true;
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      rerender(false);
      expect(screen.getByRole("group", { name: "Row of faces" })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Launch plan/ })).toBeTruthy();
    });

    it(`shows no chat list and no Archived row on a home with no chats, even with an archived project, only the row of faces and the input (${ISSUE_1134})`, () => {
      mockArchivedProjects = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
      renderHome(false);

      expect(screen.queryByRole("button", { name: "Archive chat" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Archived" })).toBeNull();
      expect(screen.getByRole("group", { name: "Row of faces" })).toBeTruthy();
    });

    it(`puts Archived, folded, at the foot of the list and opens it to every archived project and chat, whichever teammate and project are picked (${ISSUE_1134})`, () => {
      mockTeammates = WITH_TEAMMATES;
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      HISTORY.archivedChatItems = [
        listedChat({
          id: "chats/old.md",
          title: "Old trip notes",
          projectId: "archived",
          archivedAt: 1,
        }),
        listedChat({ id: "chats/coco.md", title: "Tagline options", agent: "coco", archivedAt: 1 }),
      ];
      mockArchivedProjects = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
      renderHome(false, "fall-launch");
      const archived = screen.getByRole("button", { name: "Archived" });
      expect(archived.getAttribute("aria-expanded")).toBe("false");

      fireEvent.click(archived);

      expect(screen.getByText("Spring campaign")).toBeTruthy();
      expect(screen.getByRole("button", { name: /Old trip notes/ })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Tagline options/ }));
      expect(mockOpenChat).toHaveBeenCalledWith("chats/coco.md");
    });

    it(`unarchives a chat or a project from Archived, so the chat returns to the list and the project to the projects (${ISSUE_1134})`, () => {
      HISTORY.chatHistoryItems = [listedChat({ id: "chats/launch.md", title: "Launch plan" })];
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      mockArchivedProjects = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
      renderHome(false);
      fireEvent.click(screen.getByRole("button", { name: "Archived" }));

      const [projectUnarchive, chatUnarchive] = screen.getAllByRole("button", {
        name: "Unarchive",
      });
      fireEvent.click(chatUnarchive);
      fireEvent.click(projectUnarchive);

      expect(HISTORY.setChatArchived).toHaveBeenCalledWith("chats/old.md", false);
      expect(mockSetProjectArchived).toHaveBeenCalledWith("spring", false);
    });

    it(`keeps Archived folded below the large row of faces when every chat is archived, with no other chat listed (${ISSUE_1134})`, () => {
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/old.md", title: "Old trip notes", archivedAt: 1 }),
      ];
      renderHome(false);

      expect(mockFaces).toHaveBeenLastCalledWith(expect.objectContaining({ large: true }));

      expect(screen.getByRole("button", { name: "Archived" }).getAttribute("aria-expanded")).toBe(
        "false"
      );
      expect(screen.queryByRole("button", { name: "Archive chat" })).toBeNull();
      expect(screen.getByRole("group", { name: "Row of faces" })).toBeTruthy();
    });

    it(`lists a chat whose last reply is 48 hours old under Archived with the chats archived by hand, and not in the list (${ISSUE_1135})`, () => {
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

      fireEvent.click(screen.getByRole("button", { name: "Archived" }));

      expect(screen.getByRole("button", { name: /Old budget/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Tagline options/ })).toBeTruthy();
    });

    it(`unarchives a chat archived for its age from Archived (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR)];
      renderHome(false);
      fireEvent.click(screen.getByRole("button", { name: "Archived" }));

      fireEvent.click(screen.getByRole("button", { name: "Unarchive" }));

      expect(HISTORY.setChatArchived).toHaveBeenCalledWith("chats/quiet.md", false);
    });

    it(`moves a chat to Archived once its last reply turns 48 hours old while the home is open, without reloading the list (${ISSUE_1135})`, () => {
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

    it(`shuts down the agent of every chat under Archived, archived by hand or for its age, and of no listed chat (${ISSUE_1135})`, () => {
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

    it(`lists a bookmarked chat archived by hand under Archived and leaves its bookmark in place (${ISSUE_1135})`, () => {
      const { app, bookmarks } = makeBookmarksApp([chatBookmark(1_000)], {
        "chats/kept.md": 1_000,
      });
      HISTORY.archivedChatItems = [
        listedChat({ id: "chats/kept.md", title: "Reading list", archivedAt: NOW }),
      ];

      renderHome(false, "global", app);
      fireEvent.click(screen.getByRole("button", { name: "Archived" }));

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

    it(`draws the large row of faces above a folded Archived once every chat has aged out (${ISSUE_1135})`, () => {
      HISTORY.chatHistoryItems = [repliedChat("chats/quiet.md", "Old budget", NOW - 72 * HOUR)];

      renderHome(false);

      expect(mockFaces).toHaveBeenLastCalledWith(expect.objectContaining({ large: true }));
      expect(screen.getByRole("button", { name: "Archived" }).getAttribute("aria-expanded")).toBe(
        "false"
      );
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
      renderHome(true);

      fireEvent.click(screen.getByRole("button", { name: "Maya" }));
      expect(LOCKED_ROSTER.onOpen).toHaveBeenCalledWith("maya");

      cleanup();
      mockLockedRoster = undefined;
      renderHome(true);
      fireEvent.click(screen.getByRole("button", { name: "Maya" }));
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

    it("floats the release update over the home, input included, and never over a chat", () => {
      const { rerender } = renderHome(false);
      expect(screen.getByRole("region", { name: "Release update" })).toBeTruthy();

      rerender(true);

      expect(screen.queryByRole("region", { name: "Release update" })).toBeNull();
    });
  });
});
