import {
  AgentChatView,
  type AgentChatViewControls,
  type AgentChatViewProps,
} from "@/agentMode/ui/AgentChatView";
import type { AgentChatMessage } from "@/agentMode/session/types";
import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import {
  AllChatsLink,
  AllChatsSearchRow,
  CopilotHomePageHeader,
} from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotChatBar } from "@/agentMode/ui/home/CopilotChatBar";
import { CopilotChatBarChats } from "@/agentMode/ui/home/CopilotChatBarChats";
import { CopilotChatTabs, type CopilotChatTabItem } from "@/agentMode/ui/home/CopilotChatTabs";
import { chatTabStoreFor, findChatTab } from "@/agentMode/ui/home/chatTabs";
import { homeChatStatus } from "@/agentMode/ui/home/homeChatGroups";
import { CopilotHomeArchived } from "@/agentMode/ui/home/CopilotHomeArchived";
import { CopilotHomeChats, useHomeChatData } from "@/agentMode/ui/home/CopilotHomeChats";
import {
  CopilotHomeFilter,
  useFilteredHome,
  useHomeChatFilter,
} from "@/agentMode/ui/home/CopilotHomeFilter";
import {
  CopilotHomeFrame,
  CopilotHomeLayout,
  CopilotHomeSidebar,
} from "@/agentMode/ui/home/CopilotHomeFrame";
import { CopilotHomeRelevantNotes } from "@/agentMode/ui/home/CopilotHomeRelevantNotes";
import { CopilotHomeSearchField } from "@/agentMode/ui/home/CopilotHomeSearchField";
import { pickHomeChats } from "@/agentMode/ui/home/homeChatPicks";
import { useRecentChatPicks } from "@/agentMode/ui/home/useRecentChatPicks";
import {
  useAgentHistoryControls,
  type AgentHistoryControls,
} from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useComposerFocusAfterNewChat } from "@/agentMode/ui/hooks/useComposerFocusAfterNewChat";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { RenameChatModal } from "@/agentMode/ui/RenameChatModal";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { ChatInputProvider, useChatInput } from "@/context/ChatInputContext";
import { useIsSmallerThan } from "@/hooks/useIsSmallerThan";
import { cn } from "@/lib/utils";
import { buildNativeChatId } from "@/utils/nativeChatId";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type Manager = AgentChatViewProps["manager"];
type CustomAgents = AgentChatViewProps["customAgents"];
type Teammates = AgentChatViewProps["teammates"];
type Teammate = Teammates["agents"][number];

// The chat UI never imports a feature, so the app hands the new home its teammates and the release update:
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
export interface CopilotHomeFeatures {
  CustomAgentsProvider: React.Provider<CustomAgents>;
  useTeammates: (
    manager: Manager,
    store: CustomAgents,
    chat: { sessionId: string; chatInputId: string; isLanding: boolean }
  ) => Teammates;
  useProfile: (options: {
    manager: Manager;
    store: CustomAgents;
    hiddenChats: AgentChatViewProps["hiddenAgentChats"];
    manifest: AgentChatViewProps["plugin"]["manifest"];
    sessionId: string;
    chatInputId: string;
    isLanding: boolean;
    teammates: Teammates;
    history: AgentHistoryControls;
  }) => {
    agent: object | null;
    open: (slug: string) => void;
    openChat: (id: string) => Promise<void>;
    cover: (chat: React.ReactNode) => React.ReactNode;
    openLocked?: (slug: string) => void;
  };
  TeammatePicker: React.ComponentType<{
    teammates: Teammates;
    store: CustomAgents;
    openProfile: (slug: string) => void;
    openLocked?: (slug: string) => void;
    teammateTitle: (teammate: Teammate) => string;
    focusInput: () => void;
    container: HTMLElement | null;
  }>;
  ProjectPicker: React.ComponentType<{
    projects: readonly NonNullable<AgentChatViewProps["project"]>[];
    archivedProjects: readonly NonNullable<AgentChatViewProps["project"]>[];
    projectId: string;
    onPick: (projectId: string | null) => void;
    focusInput: () => void;
    container: HTMLElement | null;
    onViewArchived: (onClosed: () => void) => void;
  }>;
  useNewChatProject: (
    manager: Manager,
    chat: { sessionId: string; chatInputId: string; isLanding: boolean }
  ) => {
    projectId: string;
    pick: (projectId: string | null) => void;
    projects: readonly NonNullable<AgentChatViewProps["project"]>[];
    projectsLoaded: boolean;
    archivedProjects: readonly NonNullable<AgentChatViewProps["project"]>[];
  };
  ChatProject: React.ComponentType<{
    project: NonNullable<AgentChatViewProps["project"]>;
    messages: readonly AgentChatMessage[];
    container: HTMLElement | null;
  }>;
  openArchivedProjects: (app: AgentChatViewProps["plugin"]["app"], onClosed: () => void) => void;
  ReleaseUpdate: React.ComponentType<{ currentVersion: string; visible: boolean }>;
  // A chat reopened in a project keeps the project's sources folder and context before the home can show the project:
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  useProject: (projectId: string) => {
    project: AgentChatViewProps["project"];
    folderPath: string | undefined;
  };
  useProjectNames: () => Readonly<Record<string, string>>;
  useTabManagement: () => boolean;
  useChatTabsOnboarding: () => (() => void) | null;
  teammateTitle: (teammate: Teammate) => string;
}

type CopilotHomeProps = Pick<
  AgentChatViewProps,
  | "backend"
  | "sessionId"
  | "chatInputId"
  | "manager"
  | "plugin"
  | "customAgents"
  | "hiddenAgentChats"
  | "onSaveChat"
  | "updateUserMessageHistory"
> & { features: CopilotHomeFeatures };

// Under this height, as in a sidebar split top and bottom, cards with previews would push the chats that need the user
// out of view, so each chat takes one line. https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
const SHORT_PANE_PX = 600;
// From this width the pane holds a 256px chats sidebar beside a full chat column, as a tab on a large monitor.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1182
const WIDE_PANE_PX = 880;

const MINUTE_MS = 60_000;

// A chat leaves Recent 48 hours after its last message, so the home looks again each minute.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
function useMinuteNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

type HomePage = "home" | "all" | "archive" | "project-archive";
const NO_CHAT_IDS: ReadonlySet<string> = new Set();
const NO_PROJECT_NAMES: Readonly<Record<string, string>> = Object.freeze({});
const NO_TAB_CHAT_IDS: readonly string[] = Object.freeze([]);
// The home's input is larger than a chat's, in 16px type, so it styles the shared input through its own box.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const HOME_COMPOSER_CLASS =
  "[&>div]:tw-min-h-32 [&>div]:tw-gap-2.5 [&>div]:tw-rounded-lg [&>div]:tw-bg-primary [&>div]:[box-shadow:var(--shadow-s)] [&>div]:tw-px-1.5 [&>div]:tw-pb-2.5 [&>div]:tw-pt-3 [&>div>div:first-child]:tw-flex-1 [&_[contenteditable]]:tw-text-text [&_[contenteditable]]:tw-leading-[1.4] [&_[contenteditable]~div]:tw-text-text [&_[contenteditable]~div]:tw-leading-[1.4]";
// A short pane's input holds one line, so its hint ends in an ellipsis instead of running into the controls below it,
// and a long draft scrolls inside it instead of pushing the chats and All chats out of the pane.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const SHORT_HOME_COMPOSER_CLASS =
  "[&>div]:tw-min-h-[84px] [&>div]:tw-px-1 [&>div]:tw-py-2.5 [&_[contenteditable]]:tw-min-h-0 [&_[contenteditable]]:tw-max-h-24 [&_[contenteditable]~div]:tw-line-clamp-1";

function useChatLabel(session: ReturnType<Manager["getActiveSession"]>): string | null {
  const subscribe = useCallback(
    (onChange: () => void) =>
      session
        ? session.subscribe({
            onMessagesChanged: () => {},
            onStatusChanged: () => {},
            onLabelChanged: onChange,
          })
        : () => {},
    [session]
  );
  return useSyncExternalStore(subscribe, () => session?.getLabel() ?? null);
}

function CopilotHomeInternal({
  backend,
  sessionId,
  chatInputId,
  manager,
  plugin,
  customAgents,
  hiddenAgentChats,
  onSaveChat,
  updateUserMessageHistory,
  features: {
    useTeammates,
    useProfile,
    TeammatePicker,
    ProjectPicker,
    useNewChatProject,
    ChatProject,
    openArchivedProjects,
    ReleaseUpdate,
    useProject,
    useProjectNames,
    useTabManagement,
    useChatTabsOnboarding,
    teammateTitle,
  },
}: CopilotHomeProps) {
  const { focusInput } = useChatInput();
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState<HomePage>("home");
  const homeListEndRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const shownPage = useRef(view);
  // A chat archived or deleted from the home hands the keyboard to the chat that takes its place, or else to the row under
  // the list: All chats, or a picked project's Archive. https://github.com/Brevilabs/obsidian-copilot-private/issues/1183
  const focusAllChats = useCallback(() => {
    if (homeListEndRef.current) homeListEndRef.current.focus();
    else focusInput();
  }, [focusInput]);
  // Opening All chats or the archive puts the keyboard on Back, and leaving All chats puts it back on the link that
  // opened it, or in the input of the chat it was opened from. https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
  // A new chat shown in its place, as from New chat in Copilot search, takes the keyboard in its input instead.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const shownSessionId = useRef(sessionId);
  useLayoutEffect(() => {
    const was = shownPage.current;
    const newChat = shownSessionId.current !== sessionId;
    shownPage.current = view;
    shownSessionId.current = sessionId;
    if (was === view) return;
    if (view === "home") (newChat ? focusInput : focusAllChats)();
    else if (was === "home" || view === "archive") backRef.current?.focus();
  }, [view, sessionId, focusAllChats, focusInput]);
  const goBack = () => setView(view === "archive" ? "all" : "home");
  const focusBack = useCallback(() => backRef.current?.focus(), []);
  const oneLine = useIsSmallerThan(rootEl, "height", SHORT_PANE_PX);
  const wide = !useIsSmallerThan(rootEl, "width", WIDE_PANE_PX);
  // The home can render on its own before the view hands it the chat just made active, still empty while it loads, so it
  // reads the chat it was handed; one that has closed since is no home, or the home's picks would apply to a dead chat.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  const activeSession = manager.getSession(sessionId);
  const isLanding = activeSession?.hasUserVisibleMessages() === false;
  const [pageSessionId, setPageSessionId] = useState(sessionId);
  // New chat, a teammate or a project picked in Copilot search shows its new chat on the home, from All chats and Archive too.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  if (pageSessionId !== sessionId) {
    setPageSessionId(sessionId);
    setView("home");
  }
  const allChats = view !== "home";
  const chatCovered = !isLanding && allChats;
  const chatLabel = useChatLabel(activeSession);
  const projectId = manager.getActiveProjectId();
  const project = useProject(projectId);
  // The home lists every chat of every project, whichever project the next message goes to.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const history = useAgentHistoryControls(manager, plugin);
  const chatData = useHomeChatData(manager, plugin, history);
  const projectNamesById = useProjectNames();
  const newChatProject = useNewChatProject(manager, { sessionId, chatInputId, isLanding });
  const chatProject = project.project;
  const { chatHistoryItems, archivedChatItems, setChatArchived } = history;
  const { running } = chatData.live;
  // A message sent in a chat archived by hand unarchives it in its note, which the list reads a moment later, and
  // leaving the chat before then must not stop the reply. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
  const archivedChatIds = useMemo(
    () => new Set(archivedChatItems.map((item) => item.id).filter((id) => !running.has(id))),
    [archivedChatItems, running]
  );
  // A chat archived by hand has its agent shut down once the home lists it so, and again once the user leaves it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
  useEffect(() => {
    void manager.shutDownChats(archivedChatIds);
  }, [manager, archivedChatIds, chatData.openChatIds, sessionId]);
  const unarchiveChat = useCallback(
    (id: string) => safeAsyncHandler(setChatArchived)(id, false),
    [setChatArchived]
  );
  const { setActiveChatArchived } = history;
  // Unarchive inside a chat removes the banner whose button had focus, which would drop the keyboard to the page.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
  const setOpenChatArchived = useCallback(
    async (archived: boolean) => {
      await setActiveChatArchived(archived);
      if (!archived) focusInput();
    },
    [setActiveChatArchived, focusInput]
  );
  const teammates = useTeammates(manager, customAgents, { sessionId, chatInputId, isLanding });
  const profile = useProfile({
    manager,
    store: customAgents,
    hiddenChats: hiddenAgentChats,
    manifest: plugin.manifest,
    sessionId,
    chatInputId,
    isLanding,
    teammates,
    history,
  });
  const [chatFilter, setChatFilter] = useHomeChatFilter(
    plugin.app,
    teammates.loaded ? teammates.agents : null,
    newChatProject.projectsLoaded ? newChatProject.projects : null
  );
  const filtered = useFilteredHome(
    chatFilter,
    projectNamesById,
    chatHistoryItems,
    archivedChatItems
  );
  const pickedProjectId = newChatProject.projects.some(
    (offered) => offered.id === newChatProject.projectId
  )
    ? newChatProject.projectId
    : null;
  const pickedProjectFilter = useMemo(
    () => ({ teammate: null, project: pickedProjectId }),
    [pickedProjectId]
  );
  const projectChats = useFilteredHome(
    pickedProjectFilter,
    projectNamesById,
    chatHistoryItems,
    archivedChatItems
  );
  const { openChat } = profile;
  // Opening a chat swaps in its input and removes the card that had focus, so the keyboard would drop to the page.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const focusOpenedChat = useComposerFocusAfterNewChat(sessionId);
  // All chats stays up while the chosen chat loads, then gives way to it, even when it is the chat All chats covers.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
  const openListedChat = useCallback(
    (id: string) => {
      focusOpenedChat();
      void openChat(id).then(() => setView("home"));
    },
    [focusOpenedChat, openChat]
  );
  const teammateBySlug = useMemo(
    () =>
      new Map<string, RecentChatCardTeammate>(
        teammates.agents.map((agent) => [
          agent.slug,
          { name: agent.name, faceSrc: agent.faceSrc, title: teammateTitle(agent) },
        ])
      ),
    [teammates.agents, teammateTitle]
  );
  const getTeammate = useCallback(
    (item: ChatHistoryItem) => (item.agent ? teammateBySlug.get(item.agent) : undefined),
    [teammateBySlug]
  );
  const chatIds = manager.getSessionChatIds(sessionId);
  const currentChat = chatHistoryItems.find((item) => chatIds.includes(item.id));
  const chatTitle =
    chatLabel ??
    currentChat?.title ??
    archivedChatItems.find((item) => chatIds.includes(item.id))?.title ??
    "";
  const now = useMinuteNow();
  const candidates = useMemo(
    () => ({
      items: chatHistoryItems,
      live: chatData.live,
      nowMs: now,
      leaveOut: NO_CHAT_IDS,
      archivedCount: archivedChatItems.length,
    }),
    [chatHistoryItems, chatData.live, now, archivedChatItems.length]
  );
  const picks = useRecentChatPicks(candidates, manager, chatData.openChatIds);
  const homeChatCount = picks.needYou.length + picks.pinned.length + picks.recent.length;
  // The current row shows where the user is, but the button should only call attention to other chats.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1161
  const others = pickHomeChats({ ...candidates, leaveOut: new Set(chatIds) });
  const chatTeammateSlug = activeSession?.agentSlug;
  const chatsList = (onOpened: () => void, compact: boolean) => (
    <CopilotChatBarChats
      {...chatData}
      candidates={candidates}
      currentChatId={currentChat?.id}
      previewSource={manager}
      oneLine={compact}
      getTeammate={getTeammate}
      projectNamesById={projectNamesById}
      onOpen={(id) => {
        onOpened();
        // Picking the current chat won't change sessions to trigger the usual input focus.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1161
        if (id === currentChat?.id) focusInput();
        else openListedChat(id);
      }}
      onOpenAllChats={() => {
        onOpened();
        setView("all");
      }}
    />
  );
  // Until the chats are known the home draws none, so a new user never sees a list flash up.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const listsChats = history.historyLoaded && picks.showAllChats;
  // A wide pane lists the chats beside the home and the chat instead of under the input or behind Chats; with only
  // archived chats there is nothing to list, so All chats stays under the input.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1182
  const sidebar = wide && listsChats && chatHistoryItems.length > 0;
  const openTeammate = profile.openLocked ?? profile.open;
  const { closeSession } = history;
  const [chatId] = chatIds;
  const chatControls = useMemo<AgentChatViewControls>(
    () => ({
      onRenameChat: () =>
        new RenameChatModal(
          plugin.app,
          chatTitle,
          async (title) => manager.renameSession(sessionId, title),
          focusInput
        ).open(),
      onShutDownChat: () => void closeSession(chatId),
      className: "tw-pr-2",
    }),
    [plugin.app, chatTitle, manager, sessionId, focusInput, closeSession, chatId]
  );
  const tabsEnabled = useTabManagement();
  const showChatTabsOnboarding = useChatTabsOnboarding();
  const onHome = isLanding && view === "home";
  useEffect(() => {
    if (onHome) showChatTabsOnboarding?.();
  }, [onHome, showChatTabsOnboarding]);
  const tabStore = useMemo(() => chatTabStoreFor(plugin.app), [plugin.app]);
  const chatTabs = useSyncExternalStore(tabStore.subscribe, tabStore.getTabs);
  const shownChatKey = isLanding ? "" : chatIds.join("\n");
  const shownChatIds = useMemo(
    () => (shownChatKey ? shownChatKey.split("\n") : NO_TAB_CHAT_IDS),
    [shownChatKey]
  );
  useEffect(() => {
    if (tabsEnabled) tabStore.open(shownChatIds);
    else tabStore.update(shownChatIds);
  }, [tabStore, tabsEnabled, shownChatIds]);
  const chatItemById = useMemo(() => {
    const byId = new Map<string, ChatHistoryItem>();
    for (const item of [...chatHistoryItems, ...archivedChatItems]) {
      byId.set(item.id, item);
      if (item.backendId && item.sessionId) {
        byId.set(buildNativeChatId(item.backendId, item.sessionId), item);
      }
    }
    return byId;
  }, [chatHistoryItems, archivedChatItems]);
  const { openChatIds } = chatData;
  // A new chat's first reply can stream before history lists it, so its tab reads the live chat until then.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1162
  const liveSessionByChatId = useMemo(() => {
    const byId = new Map<string, NonNullable<ReturnType<Manager["getSession"]>>>();
    for (const session of manager.getSessions()) {
      for (const id of manager.getSessionChatIds(session.internalId)) {
        if (openChatIds.has(id)) byId.set(id, session);
      }
    }
    return byId;
  }, [manager, openChatIds]);
  const tabChat = (tab: readonly string[] | undefined) => {
    const item = tab?.map((id) => chatItemById.get(id)).find(Boolean);
    const liveId = item ? undefined : tab?.find((id) => liveSessionByChatId.has(id));
    return { item, liveId, live: liveId ? liveSessionByChatId.get(liveId) : undefined };
  };
  useEffect(() => {
    if (!history.historyLoaded) return;
    tabStore.retain(
      (id) => chatItemById.has(id) || openChatIds.has(id) || shownChatIds.includes(id)
    );
  }, [tabStore, history.historyLoaded, chatItemById, openChatIds, shownChatIds]);
  const activeTab = shownChatIds.length > 0 ? findChatTab(chatTabs, shownChatIds) : -1;
  const tabItems: CopilotChatTabItem[] = tabsEnabled
    ? chatTabs.flatMap((tab, index) => {
        const { item, liveId, live } = tabChat(tab);
        const active = index === activeTab;
        if (!item && !live && !active) return [];
        const { waiting } = chatData.live;
        const liveStatus =
          liveId && waiting.has(liveId)
            ? "waiting"
            : liveId && running.has(liveId)
              ? "running"
              : "idle";
        return [
          {
            key: tab[0],
            title: (active && chatTitle) || item?.title || live?.getLabel() || "",
            status: item ? homeChatStatus(item, chatData.live) : liveStatus,
            active,
            backendId:
              item?.backendId ?? live?.backendId ?? (active ? activeSession?.backendId : undefined),
            teammate: item
              ? getTeammate(item)
              : live?.agentSlug
                ? teammateBySlug.get(live.agentSlug)
                : undefined,
          },
        ];
      })
    : [];
  const openTab = (key: string) => {
    const tab = chatTabs.find((ids) => ids[0] === key);
    const { item, liveId } = tabChat(tab);
    const chatId = item?.id ?? liveId;
    if (tab && findChatTab([tab], shownChatIds) === 0) focusInput();
    else if (chatId) openListedChat(chatId);
  };
  const renameTab = (key: string, title: string) => {
    const { item, live } = tabChat(chatTabs.find((ids) => ids[0] === key));
    if (item) void history.updateChatTitle(item.id, title);
    else manager.renameSession(live?.internalId ?? sessionId, title);
  };
  const closeTab = (key: string, goHome?: () => void) => {
    const index = tabItems.findIndex((tab) => tab.key === key);
    const neighbor = tabItems[index + 1] ?? tabItems[index - 1];
    tabStore.close([key]);
    if (!tabItems[index]?.active) return;
    if (neighbor) openTab(neighbor.key);
    // Closing the last tab leaves no chat to switch to, so the pane goes back to the home.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1162
    else goHome?.();
  };
  const profileOpen = profile.agent !== null;
  const profileWasOpen = useRef(profileOpen);
  // A profile that closes on its own, as when its teammate is deleted from it, takes the focused control with it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  useEffect(() => {
    if (profileWasOpen.current && !profileOpen) focusInput();
    profileWasOpen.current = profileOpen;
  }, [profileOpen, focusInput]);

  const relevantNotes = (
    <CopilotHomeRelevantNotes
      onOpenPane={() =>
        void plugin.activateRelevantNotesView().then(() => {
          // The pane can open as a tab over Copilot Chat, and the cursor must not go to an input nobody can see.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
          if (rootEl?.isShown()) focusInput();
        })
      }
      onAddToChat={(note) => void plugin.addNoteToActiveChat(note)}
      container={rootEl}
    />
  );
  const openSettings = (ownerWindow: Window) => plugin.openCopilotSettings(ownerWindow);
  const openSearch = safeAsyncHandler(() => plugin.openCopilotSearch("all"));
  const searchChats = safeAsyncHandler(() => plugin.openCopilotSearch("chats"));
  const projectChatList = (archiveOpened: boolean) => (
    <CopilotHomeArchived
      list={
        projectChats.listed.length > 0 && (
          <CopilotHomeChats
            key={pickedProjectId}
            {...chatData}
            items={projectChats.listed}
            getTeammate={getTeammate}
            // Every chat in a project's own list is in that project, so its rows name none.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/1183
            projectNamesById={NO_PROJECT_NAMES}
            onOpen={openListedChat}
            onFocusLost={focusAllChats}
            oneLine={oneLine}
          />
        )
      }
      chats={projectChats.archived}
      getTeammate={getTeammate}
      onOpen={openListedChat}
      onUnarchive={unarchiveChat}
      opened={archiveOpened}
      onOpenArchive={() => setView("project-archive")}
      onFocusLost={archiveOpened ? focusBack : focusAllChats}
      oneLine={oneLine}
      archiveRowRef={archiveOpened ? undefined : homeListEndRef}
    />
  );
  const allChatsPage = (input: React.ReactNode) => (
    <CopilotHomeLayout
      input={input}
      below={
        view === "project-archive" ? (
          <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-pt-2">
            {projectChatList(true)}
          </div>
        ) : (
          <>
            <AllChatsSearchRow
              search={<CopilotHomeSearchField onOpen={searchChats} />}
              filter={
                <CopilotHomeFilter
                  filter={chatFilter}
                  onChange={setChatFilter}
                  teammates={teammates.agents}
                  projects={newChatProject.projects}
                  container={rootEl}
                />
              }
            />
            {/* A filter that leaves nothing keeps Archive as the list's one row, as when every chat is archived.
              https://github.com/Brevilabs/obsidian-copilot-private/issues/1138 */}
            <CopilotHomeArchived
              list={
                filtered.listed.length > 0 && (
                  // A pick lists other chats, so the list starts over at its first step at the top instead of
                  // mounting every step the last list had loaded. https://github.com/Brevilabs/obsidian-copilot-private/issues/1138
                  <CopilotHomeChats
                    key={[chatFilter.teammate, String(chatFilter.project)].join("/")}
                    {...chatData}
                    items={filtered.listed}
                    getTeammate={getTeammate}
                    projectNamesById={projectNamesById}
                    onOpen={openListedChat}
                    onFocusLost={focusBack}
                    oneLine={oneLine}
                  />
                )
              }
              chats={filtered.archived}
              getTeammate={getTeammate}
              onOpen={openListedChat}
              onUnarchive={unarchiveChat}
              opened={view === "archive"}
              onOpenArchive={() => setView("archive")}
              onFocusLost={focusBack}
              oneLine={oneLine}
            />
          </>
        )
      }
    />
  );

  return (
    <CopilotHomeFrame
      rootRef={setRootEl}
      sidebar={sidebar && <CopilotHomeSidebar>{chatsList(() => {}, true)}</CopilotHomeSidebar>}
      header={
        isLanding && (
          <>
            {view === "home" ? (
              <AgentChatHeader
                onOpenCopilotSearch={openSearch}
                onOpenSettings={openSettings}
                actions={relevantNotes}
              />
            ) : (
              <CopilotHomePageHeader
                title={view === "all" ? "All chats" : "Archive"}
                backRef={backRef}
                onBack={goBack}
              />
            )}
            <CopilotChatTabs
              tabs={tabItems}
              onSelect={openTab}
              onClose={closeTab}
              onRename={renameTab}
            />
          </>
        )
      }
      onKeyDown={(event) => {
        // A menu inside the page closes on Escape first and marks the key handled, so only a free Escape goes back. On the
        // home it goes nowhere: Obsidian's own Escape would hand the keyboard to the page.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        if (view !== "home") goBack();
      }}
    >
      {chatCovered && (
        // All chats opened from a chat's Chats list covers the chat, hidden and kept as it was for Back to return to.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
        <div className="tw-absolute tw-inset-0 tw-flex tw-flex-col [&~*]:tw-invisible">
          <CopilotHomePageHeader
            title={view === "all" ? "All chats" : "Archive"}
            backRef={backRef}
            onBack={goBack}
          />
          <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-px-2">
            {allChatsPage(null)}
          </div>
        </div>
      )}
      {profile.cover(
        <AgentChatView
          backend={backend}
          sessionId={sessionId}
          chatInputId={chatInputId}
          manager={manager}
          plugin={plugin}
          customAgents={customAgents}
          hiddenAgentChats={hiddenAgentChats}
          onSaveChat={onSaveChat}
          updateUserMessageHistory={updateUserMessageHistory}
          container={rootEl}
          history={{ ...history, setActiveChatArchived: setOpenChatArchived }}
          teammates={teammates}
          openProfile={profile.open}
          project={project.project}
          projectFolderPath={project.folderPath}
          hintProjectName={isLanding ? projectNamesById[newChatProject.projectId] : undefined}
          projectControl={
            chatProject &&
            ((messages) => (
              <ChatProject project={chatProject} messages={messages} container={rootEl} />
            ))
          }
          controls={chatControls}
          composerClassName={
            isLanding
              ? cn(
                  HOME_COMPOSER_CLASS,
                  oneLine && SHORT_HOME_COMPOSER_CLASS,
                  allChats && "tw-hidden"
                )
              : "tw-mx-2 tw-mb-2"
          }
          chatCovered={chatCovered || profileOpen}
          transcriptClassName="tw-pt-3"
          aboveChat={<ReleaseUpdate currentVersion={plugin.manifest.version} visible={isLanding} />}
          topBar={(startNewChat) =>
            activeSession &&
            (tabsEnabled ? (
              <CopilotChatTabs
                tabs={tabItems}
                onSelect={openTab}
                onClose={(key) => closeTab(key, () => void startNewChat())}
                onRename={renameTab}
                onNewChat={() => void startNewChat()}
              />
            ) : (
              // A chat link or command swaps the chat without a pick from the list, so each chat gets a fresh bar with its list closed.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              <CopilotChatBar
                key={sessionId}
                title={chatTitle}
                backendId={activeSession.backendId}
                teammate={chatTeammateSlug ? teammateBySlug.get(chatTeammateSlug) : undefined}
                onBack={() => void startNewChat()}
                onOpenProfile={() => chatTeammateSlug && openTeammate(chatTeammateSlug)}
                needYouCount={others.needYou.length}
                othersRunning={others.anyRunning}
                chats={sidebar ? undefined : (closeList) => chatsList(closeList, oneLine)}
              />
            ))
          }
          renderStartScreen={(input) =>
            view === "home" ? (
              <CopilotHomeLayout
                centered
                compact={oneLine}
                who={
                  <>
                    <TeammatePicker
                      teammates={teammates}
                      store={customAgents}
                      openProfile={profile.open}
                      openLocked={profile.openLocked}
                      teammateTitle={teammateTitle}
                      focusInput={focusInput}
                      container={rootEl}
                    />
                    <ProjectPicker
                      projects={newChatProject.projects}
                      archivedProjects={newChatProject.archivedProjects}
                      onViewArchived={(onClosed) => openArchivedProjects(plugin.app, onClosed)}
                      projectId={newChatProject.projectId}
                      onPick={newChatProject.pick}
                      focusInput={focusInput}
                      container={rootEl}
                    />
                  </>
                }
                input={input}
                below={
                  !sidebar &&
                  (pickedProjectId
                    ? history.historyLoaded &&
                      projectChats.listed.length + projectChats.archived.length > 0
                    : listsChats) && (
                    // The chats scroll under the input and All chats stays under them.
                    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
                    <div className={cn("tw-flex tw-min-h-0 tw-flex-col", !oneLine && "tw-mt-9")}>
                      {/* A picked project lists all of its chats as All chats does, with its own Archive under them.
                          https://github.com/Brevilabs/obsidian-copilot-private/issues/1183 */}
                      {pickedProjectId ? (
                        projectChatList(false)
                      ) : (
                        <>
                          {homeChatCount > 0 && (
                            <div className="tw-min-h-0 tw-overflow-y-auto">
                              <CopilotHomeChats
                                {...chatData}
                                picks={picks}
                                getTeammate={getTeammate}
                                projectNamesById={projectNamesById}
                                onOpen={openListedChat}
                                onFocusLost={focusAllChats}
                                oneLine={oneLine}
                              />
                            </div>
                          )}
                          <div
                            className={cn(
                              "tw-shrink-0",
                              oneLine ? "tw-pb-1.5 tw-pt-0.5" : "tw-pt-2"
                            )}
                          >
                            <AllChatsLink
                              buttonRef={homeListEndRef}
                              onClick={() => setView("all")}
                              short={oneLine}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )
                }
              />
            ) : (
              allChatsPage(input)
            )
          }
        />
      )}
    </CopilotHomeFrame>
  );
}

export const CopilotHome: React.FC<CopilotHomeProps> = (props) => {
  const { CustomAgentsProvider } = props.features;
  return (
    <ChatInputProvider>
      <CustomAgentsProvider value={props.customAgents}>
        <CopilotHomeInternal {...props} />
      </CustomAgentsProvider>
    </ChatInputProvider>
  );
};
