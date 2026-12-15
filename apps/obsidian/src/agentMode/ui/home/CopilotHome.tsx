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
import { groupHomeChats } from "@/agentMode/ui/home/homeChatGroups";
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

type HomePage = "home" | "all" | "archive";
const NO_CHAT_IDS: ReadonlySet<string> = new Set();
// The home's input is larger than a chat's, in 16px type, so it styles the shared input through its own box.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const HOME_COMPOSER_CLASS =
  "[&>div]:tw-min-h-32 [&>div]:tw-gap-2.5 [&>div]:tw-rounded-lg [&>div]:tw-bg-primary [&>div]:tw-shadow-[shadow:var(--shadow-s)] [&>div]:tw-px-1.5 [&>div]:tw-pb-2.5 [&>div]:tw-pt-3 [&>div>div:first-child]:tw-flex-1 [&_[contenteditable]]:tw-text-text [&_[contenteditable]]:tw-leading-[1.4] [&_[contenteditable]~div]:tw-text-text [&_[contenteditable]~div]:tw-leading-[1.4]";
// A short pane's input holds one line, so its hint ends in an ellipsis instead of running into the controls below it,
// and a long draft scrolls inside it instead of pushing All chats off a home that never scrolls.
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
    teammateTitle,
  },
}: CopilotHomeProps) {
  const { focusInput } = useChatInput();
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState<HomePage>("home");
  const allChatsLinkRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const shownPage = useRef(view);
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
    shownPage.current = view;
    shownSessionId.current = sessionId;
    if (was === view) return;
    if (view === "home") (newChat ? focusInput : focusAllChats)();
    else if (was === "home" || view === "archive") backRef.current?.focus();
  }, [view, sessionId, focusAllChats, focusInput]);
  const goBack = () => setView(view === "archive" ? "all" : "home");
  const focusBack = useCallback(() => backRef.current?.focus(), []);
  const oneLine = useIsShorterThan(rootEl, SHORT_PANE_PX);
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
  // Reading a chat can move it past its neighbors. Wait for the incoming chat to load before checking for a manual switch.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1161
  const lastMove = useRef<{ target: string; order: readonly string[] } | null>(null);
  useLayoutEffect(() => {
    const move = lastMove.current;
    if (!isLanding && move && !manager.getSessionChatIds(sessionId).includes(move.target)) {
      lastMove.current = null;
    }
  }, [manager, sessionId, isLanding]);
  // The popover can omit either neighbor, and a chat missing from history must not send the user back to the first row.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1161
  const moveChat = (direction: 1 | -1, checking: boolean) => {
    if (manager.getActiveSession() !== activeSession) return false;
    const ids = manager.getSessionChatIds(sessionId);
    const available = new Set(chatHistoryItems.map((chat) => chat.id));
    let order = lastMove.current?.order;
    if (!order || order.length !== available.size || order.some((id) => !available.has(id))) {
      const { needYou, regular } = groupHomeChats(chatHistoryItems, chatData.live);
      order = [...needYou, ...regular].map((chat) => chat.id);
    }
    const index = order.findIndex((id) => ids.includes(id));
    const target = index < 0 ? undefined : order[index + direction];
    if (!target) return false;
    if (!checking) {
      lastMove.current = { target, order };
      openListedChat(target);
    }
    return true;
  };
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
  const { needYouCount, anyRunning: othersRunning } = pickHomeChats({
    ...chatsCandidates,
    room: 0,
  });
  const chatTeammateSlug = activeSession?.agentSlug;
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
      }
    />
  );

  return (
    <CopilotHomeFrame
      rootRef={setRootEl}
      header={
        isLanding &&
        (view === "home" ? (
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
        ))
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
            activeSession && (
              // A chat link or command swaps the chat without a pick from the list, so each chat gets a fresh bar with its list closed.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              <CopilotChatBar
                key={sessionId}
                title={chatTitle}
                backendId={activeSession.backendId}
                teammate={chatTeammateSlug ? teammateBySlug.get(chatTeammateSlug) : undefined}
                onBack={() => void startNewChat()}
                onMoveChat={isLanding || chatCovered || profileOpen ? undefined : moveChat}
                onOpenProfile={() => chatTeammateSlug && openTeammate(chatTeammateSlug)}
                needYouCount={needYouCount}
                othersRunning={othersRunning}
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
                      setView("all");
                    }}
                  />
                )}
              />
            )
          }
          renderStartScreen={(input) =>
            view === "home" ? (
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
                          onClick={() => setView("all")}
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
