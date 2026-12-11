import {
  AgentChatView,
  type AgentChatViewControls,
  type AgentChatViewProps,
} from "@/agentMode/ui/AgentChatView";
import { EVERY_CHAT_SCOPE, type AgentChatMessage } from "@/agentMode/session/types";
import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import {
  AllChatsLink,
  AllChatsSearchRow,
  CopilotHomePageHeader,
} from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotChatBar } from "@/agentMode/ui/home/CopilotChatBar";
import { CopilotChatBarChats } from "@/agentMode/ui/home/CopilotChatBarChats";
import { CopilotHomeArchived } from "@/agentMode/ui/home/CopilotHomeArchived";
import { CopilotHomeChats, useHomeChatData } from "@/agentMode/ui/home/CopilotHomeChats";
import {
  CopilotHomeFilter,
  useFilteredHome,
  useHomeChatFilter,
} from "@/agentMode/ui/home/CopilotHomeFilter";
import { CopilotHomeFrame, CopilotHomeLayout } from "@/agentMode/ui/home/CopilotHomeFrame";
import { CopilotHomeRelevantNotes } from "@/agentMode/ui/home/CopilotHomeRelevantNotes";
import { CopilotHomeSearchField } from "@/agentMode/ui/home/CopilotHomeSearchField";
import { pickHomeChats } from "@/agentMode/ui/home/homeChatPicks";
import { useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import {
  useAgentHistoryControls,
  type AgentHistoryControls,
} from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useComposerFocusAfterNewChat } from "@/agentMode/ui/hooks/useComposerFocusAfterNewChat";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { RenameChatModal } from "@/agentMode/ui/RenameChatModal";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { ChatInputProvider, useChatInput } from "@/context/ChatInputContext";
import { useIsShorterThan } from "@/hooks/useIsShorterThan";
import { cn } from "@/lib/utils";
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
    chat: { sessionId: string; chatInputId: string; isLanding: boolean },
    options: { keepTeammatePicked: boolean }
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
    archivedPlace: string;
  }) => {
    agent: object | null;
    open: (slug: string) => void;
    openChat: (id: string) => Promise<void>;
    cover: (chat: React.ReactNode) => React.ReactNode;
    lockedRoster: LockedTeammates | undefined;
  };
  TeammatePicker: React.ComponentType<{
    teammates: Teammates;
    store: CustomAgents;
    openProfile: (slug: string) => void;
    locked: LockedTeammates | undefined;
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
  teammateTitle: (teammate: Teammate) => string;
}

interface LockedTeammates {
  onOpen: (slug: string) => void;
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

const KEEP_TEAMMATE_PICKED = Object.freeze({ keepTeammatePicked: true });
// Under this height, as in a sidebar split top and bottom, cards with previews would push the chats that need the user
// out of view, so each chat takes one line. https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
const SHORT_PANE_PX = 600;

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

// All chats returns to the page that opened it: the home, or the chat whose Chats list opened it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
type AllChatsReturn = "home" | "chat";
type HomePage = { page: "home" } | { page: "all" | "archive"; backTo: AllChatsReturn };
const HOME_PAGE: HomePage = { page: "home" };
const NO_CHAT_IDS: ReadonlySet<string> = new Set();
// The home's input is larger than a chat's, in 16px type, so it styles the shared input through its own box.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const HOME_COMPOSER_CLASS =
  "[&>div]:tw-min-h-32 [&>div]:tw-gap-2.5 [&>div]:tw-rounded-lg [&>div]:tw-bg-primary [&>div]:tw-shadow-[shadow:var(--shadow-s)] [&>div]:tw-px-1.5 [&>div]:tw-pb-2.5 [&>div]:tw-pt-3 [&>div>div:first-child]:tw-flex-1 [&_[contenteditable]]:tw-text-text [&_[contenteditable]]:tw-leading-[1.4] [&_[contenteditable]~div]:tw-text-text [&_[contenteditable]~div]:tw-leading-[1.4]";
// A short pane's input holds one line, so its hint ends in an ellipsis instead of running into the controls below it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const SHORT_HOME_COMPOSER_CLASS =
  "[&>div]:tw-min-h-[84px] [&>div]:tw-px-1 [&>div]:tw-py-2.5 [&_[contenteditable]]:tw-min-h-0 [&_[contenteditable]~div]:tw-line-clamp-1";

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
    teammateTitle,
  },
}: CopilotHomeProps) {
  const { focusInput } = useChatInput();
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState<HomePage>(HOME_PAGE);
  const allChatsLinkRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const shownPage = useRef(view.page);
  // A chat archived or deleted from the home hands the keyboard to the chat that takes its place, or else to All chats.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const focusAllChats = useCallback(() => {
    if (allChatsLinkRef.current) allChatsLinkRef.current.focus();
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
    shownPage.current = view.page;
    shownSessionId.current = sessionId;
    if (was === view.page) return;
    if (view.page === "home") (newChat ? focusInput : focusAllChats)();
    else if (was === "home" || view.page === "archive") backRef.current?.focus();
  }, [view.page, sessionId, focusAllChats, focusInput]);
  const goBack = () => {
    if (view.page === "archive") setView({ page: "all", backTo: view.backTo });
    else setView(HOME_PAGE);
  };
  const focusBack = useCallback(() => backRef.current?.focus(), []);
  const oneLine = useIsShorterThan(rootEl, SHORT_PANE_PX);
  const activeSession = manager.getActiveSession();
  const isLanding = !activeSession?.hasUserVisibleMessages();
  // A chat opened from All chats replaces the home, and coming back from it starts at the home.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  if (!isLanding && view.page !== "home" && view.backTo === "home") setView(HOME_PAGE);
  const [pageSessionId, setPageSessionId] = useState(sessionId);
  // New chat, a teammate or a project picked in Copilot search shows its new chat on the home, from All chats and Archive too.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  if (pageSessionId !== sessionId) {
    setPageSessionId(sessionId);
    setView(HOME_PAGE);
  }
  const allChats = view.page !== "home";
  const chatCovered = !isLanding && allChats;
  const chatLabel = useChatLabel(activeSession);
  const projectId = manager.getActiveProjectId();
  const project = useProject(projectId);
  // The home lists every chat of every project, whichever project the next message goes to.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const history = useAgentHistoryControls(manager, plugin, EVERY_CHAT_SCOPE);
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
  const teammates = useTeammates(
    manager,
    customAgents,
    { sessionId, chatInputId, isLanding },
    KEEP_TEAMMATE_PICKED
  );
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
    archivedPlace: "Archive",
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
  const { openChat } = profile;
  // Opening a chat swaps in its input and removes the card that had focus, so the keyboard would drop to the page.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const focusOpenedChat = useComposerFocusAfterNewChat(sessionId);
  const openListedChat = useCallback(
    (id: string) => {
      focusOpenedChat();
      void openChat(id);
    },
    [focusOpenedChat, openChat]
  );
  // All chats opened over a chat stays up while the chosen chat loads, then gives way to it, even when it is that chat.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
  const openFromAllChats = useCallback(
    (id: string) => {
      focusOpenedChat();
      void openChat(id).then(() => setView(HOME_PAGE));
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
  const chatTitle =
    chatLabel ??
    [...chatHistoryItems, ...archivedChatItems].find((item) => chatIds.includes(item.id))?.title ??
    "";
  const openChatIdsKey = chatIds.join("\n");
  const now = useMinuteNow();
  const [homeLayoutEl, setHomeLayoutEl] = useState<HTMLDivElement | null>(null);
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
  const laidOut = useMemo(() => ({ candidates, oneLine }), [candidates, oneLine]);
  const room = useHomeChatRoom(homeLayoutEl, history.historyLoaded && laidOut);
  const picks = useMemo(() => pickHomeChats({ ...candidates, room }), [candidates, room]);
  const homeChatCount = picks.needYou.length + picks.pinned.length + picks.recent.length;
  const chatsCandidates = useMemo(
    () => ({ ...candidates, leaveOut: new Set(openChatIdsKey.split("\n")) }),
    [candidates, openChatIdsKey]
  );
  const needYouCount = pickHomeChats({ ...chatsCandidates, room: 0 }).needYouCount;
  const chatTeammateSlug = activeSession?.agentSlug;
  const openTeammate = profile.lockedRoster?.onOpen ?? profile.open;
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
      app={plugin.app}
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
  const allChatsBackTo = view.page === "home" ? "home" : view.backTo;
  const allChatsPage = (input: React.ReactNode) => (
    <CopilotHomeLayout
      input={input}
      below={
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
                  onOpen={openFromAllChats}
                  onFocusLost={focusBack}
                  oneLine={oneLine}
                />
              )
            }
            chats={filtered.archived}
            getTeammate={getTeammate}
            onOpen={openFromAllChats}
            onUnarchive={unarchiveChat}
            opened={view.page === "archive"}
            onOpenArchive={() => setView({ page: "archive", backTo: allChatsBackTo })}
            onFocusLost={focusBack}
            oneLine={oneLine}
          />
        </>
      }
    />
  );

  return (
    <CopilotHomeFrame
      rootRef={setRootEl}
      header={
        isLanding &&
        (view.page === "home" ? (
          <AgentChatHeader
            plainSearchIcon
            onOpenCopilotSearch={openSearch}
            onOpenSettings={openSettings}
            actions={relevantNotes}
          />
        ) : (
          <CopilotHomePageHeader
            title={view.page === "all" ? "All chats" : "Archive"}
            backRef={backRef}
            onBack={goBack}
          />
        ))
      }
      onKeyDown={(event) => {
        // A menu inside the page closes on Escape first and marks the key handled, so only a free Escape goes back.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
        if (event.key !== "Escape" || event.defaultPrevented || view.page === "home") return;
        event.preventDefault();
        event.stopPropagation();
        goBack();
      }}
    >
      {chatCovered && (
        // All chats opened from a chat's Chats list covers the chat, hidden and kept as it was for Back to return to.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
        <div className="tw-absolute tw-inset-0 tw-flex tw-flex-col [&~*]:tw-invisible">
          <CopilotHomePageHeader
            title={view.page === "all" ? "All chats" : "Archive"}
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
          projectMissing={false}
          hintProjectName={isLanding ? projectNamesById[newChatProject.projectId] : undefined}
          projectControl={
            chatProject &&
            ((messages) => (
              <ChatProject project={chatProject} messages={messages} container={rootEl} />
            ))
          }
          controls={chatControls}
          dropOverlayOnInputOnly={false}
          composerClassName={
            isLanding
              ? cn(
                  HOME_COMPOSER_CLASS,
                  oneLine && SHORT_HOME_COMPOSER_CLASS,
                  allChats && "tw-hidden"
                )
              : "tw-mx-2 tw-mb-2"
          }
          transcriptClassName="tw-pt-3"
          aboveChat={<ReleaseUpdate currentVersion={plugin.manifest.version} visible={isLanding} />}
          topBar={(startNewChat) =>
            activeSession && (
              // A chat link or command swaps the chat without a pick from the list, so each chat gets a fresh bar with its list closed.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              <CopilotChatBar
                key={sessionId}
                title={chatTitle}
                backendId={activeSession.backendId}
                teammate={chatTeammateSlug ? teammateBySlug.get(chatTeammateSlug) : undefined}
                onBack={() => void startNewChat()}
                onOpenProfile={() => chatTeammateSlug && openTeammate(chatTeammateSlug)}
                needYouCount={needYouCount}
                chats={(closeList, room) => (
                  <CopilotChatBarChats
                    {...chatData}
                    candidates={chatsCandidates}
                    room={room}
                    oneLine={oneLine}
                    getTeammate={getTeammate}
                    projectNamesById={projectNamesById}
                    onOpen={(id) => {
                      closeList();
                      openListedChat(id);
                    }}
                    onOpenAllChats={() => {
                      closeList();
                      setView({ page: "all", backTo: "chat" });
                    }}
                  />
                )}
              />
            )
          }
          renderStartScreen={(input) =>
            view.page === "home" ? (
              <CopilotHomeLayout
                rootRef={setHomeLayoutEl}
                centered
                compact={oneLine}
                who={
                  <>
                    <TeammatePicker
                      teammates={teammates}
                      store={customAgents}
                      openProfile={profile.open}
                      locked={profile.lockedRoster}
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
                  // Until the chats are known the home draws none, so a new user never sees a list flash up.
                  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
                  history.historyLoaded &&
                  picks.showAllChats && (
                    <div className={cn("tw-flex tw-flex-col", !oneLine && "tw-mt-9")}>
                      {homeChatCount > 0 && (
                        <CopilotHomeChats
                          {...chatData}
                          picks={picks}
                          getTeammate={getTeammate}
                          projectNamesById={projectNamesById}
                          onOpen={openListedChat}
                          onFocusLost={focusAllChats}
                          oneLine={oneLine}
                        />
                      )}
                      <div className={oneLine ? "tw-pb-1.5 tw-pt-0.5" : "tw-pt-2"}>
                        <AllChatsLink
                          buttonRef={allChatsLinkRef}
                          onClick={() => setView({ page: "all", backTo: "home" })}
                          short={oneLine}
                        />
                      </div>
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
