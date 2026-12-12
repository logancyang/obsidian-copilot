import { AgentChatView, type AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { AgentLandingStack } from "@/agentMode/ui/AgentLandingStack";
import { AgentHomeHeading } from "@/agentMode/ui/AgentHomeHeading";
import { CreateProjectPanel } from "@/projects/ui/CreateProjectPanel";
import { AgentProjectHeader } from "@/projects/ui/AgentProjectHeader";
import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { ProjectFilesView } from "@/projects/ui/ProjectFilesView";
import { AgentTabStrip, useNavigatorDot } from "@/agentMode/ui/AgentTabStrip";
import { AgentHomeReleaseUpdate } from "@/components/release-update/AgentHomeReleaseUpdate";
import { RelevantNotes } from "@/components/chat-components/RelevantNotes";
import { AgentHomeShelf, type AgentHomeShelfSection } from "@/agentMode/ui/AgentHomeShelf";
import { ArchivedChatsModal, createProjectArchiveActions } from "@/agentMode/ui/ArchivedChatsModal";
import { GlobalRecentChatsSection } from "@/agentMode/ui/GlobalRecentChatsSection";
import {
  useHomeShelfTab,
  HOME_SHELF_TAB_STORAGE_KEY,
  PROJECT_SHELF_TAB_STORAGE_KEY,
} from "@/agentMode/ui/homeShelfPrefs";
import {
  leaveDeletedProject,
  projectNavigation,
  projectRowActions,
} from "@/projects/ui/AgentProjectRowActions";
import { ProjectPickerList } from "@/projects/ui/ProjectPickerList";
import { RelevantNotesShelfPanel } from "@/agentMode/ui/RelevantNotesShelfPanel";
import { useRelevantNotesPaneOpen } from "@/agentMode/ui/useRelevantNotesPaneOpen";
import { useAgentChatRuntimeState } from "@/agentMode/ui/hooks/useAgentChatRuntimeState";
import { useManagerSetSnapshot } from "@/agentMode/ui/hooks/useManagerSetSnapshot";
import { useAgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useAgentInputDrafts } from "@/agentMode/ui/hooks/useAgentInputDrafts";
import { useAttentionChatIds } from "@/agentMode/ui/hooks/useAttentionChatIds";
import { useRunningChatIds } from "@/agentMode/ui/hooks/useRunningChatIds";
import { useRefreshEmptyLandingOnContextSourceChange } from "@/projects/hooks/useRefreshEmptyLandingOnContextSourceChange";
import { useIsShorterThan } from "@/hooks/useIsShorterThan";
import { toggleAgentPin, useAgentHomeProfile } from "@/agents/agentMode/ui/AgentProfile";
import { AgentRoster } from "@/agents/ui/AgentRoster";
import {
  dismissFirstAgentBanner,
  FirstAgentBanner,
  useFirstAgentBannerVisible,
} from "@/agents/ui/FirstAgentBanner";
import { useAgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { CustomAgentStoreContext } from "@/agents/ui/useCustomAgents";
import { useAgentRecentChats } from "@/agents/ui/useAgentRecentChats";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import { createProjectAndEnter } from "@/projects/ui/AgentProjectCreateForm";
import { AppContext } from "@/context";
import { ChatInputProvider } from "@/context/ChatInputContext";
import { cn } from "@/lib/utils";
import { logError } from "@/logger";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { getProjectLandingCaptureSignature } from "@/projects/projectContextSignature";
import { getProjectFolderPath } from "@/projects/projectPaths";
import {
  getCachedProjectRecordById,
  useActiveProjects,
  useArchivedProjects,
  useProjects,
} from "@/projects/state";
import { useSettingsValue } from "@/settings/model";
import { FileSearch, Files, Folder, MessageSquare } from "lucide-react";
import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";

export interface AgentHomeNavigator {
  open: boolean;
  toggle: () => void;
  enabled: boolean;
}

interface AgentHomeProps extends Pick<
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
> {
  navigator: AgentHomeNavigator;
}

const EMPTY_PROJECT_NAMES_BY_ID: Readonly<Record<string, string>> = Object.freeze({});
// A chat pane under this height, as in a sidebar split top and bottom, picks its teammate from one dropdown line.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1078
const SHORT_PANE_PX = 600;

const AgentHomeInternal: React.FC<AgentHomeProps> = ({
  backend,
  sessionId,
  chatInputId,
  manager,
  plugin,
  customAgents,
  hiddenAgentChats,
  onSaveChat,
  updateUserMessageHistory,
  navigator,
}) => {
  const appContext = useContext(AppContext);
  const app = plugin.app || appContext;
  const settings = useSettingsValue();
  const isRelevantNotesPaneOpen = useRelevantNotesPaneOpen(app);
  const draft = useAgentInputDrafts({ store: manager.drafts, chatInputId });
  const { messages } = useAgentChatRuntimeState(backend);

  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const shortPane = useIsShorterThan(rootEl, SHORT_PANE_PX);

  const projects = useProjects();
  const activeProjects = useActiveProjects();
  const archivedProjects = useArchivedProjects();
  const archivedProjectKey = archivedProjects.map((project) => project.id).join("\n");
  const projectNamesById = useMemo<Readonly<Record<string, string>>>(() => {
    if (projects.length === 0) return EMPTY_PROJECT_NAMES_BY_ID;
    return Object.fromEntries(projects.map((project) => [project.id, project.name]));
  }, [projects]);

  const projectUsageManager = useMemo(
    () => ProjectFileManager.getInstance(app).getProjectUsageTimestampsManager(),
    [app]
  );

  const activeProjectId = manager.getActiveProjectId();
  const isProjectScope = activeProjectId !== GLOBAL_SCOPE;
  const activeProject = isProjectScope ? projects.find((p) => p.id === activeProjectId) : undefined;
  const isOrphanedProject = isProjectScope && !activeProject;
  const activeProjectRecord = isProjectScope ? getCachedProjectRecordById(activeProjectId) : null;
  const projectFolderPath = activeProjectRecord
    ? getProjectFolderPath(activeProjectRecord.folderName)
    : undefined;
  const projectName = activeProject?.name ?? "";

  const history = useAgentHistoryControls(manager, plugin, activeProjectId);
  const {
    chatHistoryItems,
    archivedChatItems,
    loadChatHistory: handleLoadChatHistory,
    loadChat: handleLoadChat,
    updateChatTitle: handleUpdateChatTitle,
    deleteChat: handleDeleteChat,
    deleteChats: handleDeleteChats,
    setChatPinned: handleSetChatPinned,
    setChatArchived: handleSetChatArchived,
    archiveChats: handleArchiveChats,
    openSourceFile: handleOpenSourceFile,
    copyChatLink: handleCopyHistoryChatLink,
    getChatBookmarkState,
    setChatBookmarked: handleSetChatBookmarked,
    closeSession: handleCloseSession,
  } = history;

  const handleLoadChatHistorySafely = safeAsyncHandler(handleLoadChatHistory);

  const handleViewArchived = useCallback(
    () =>
      new ArchivedChatsModal(app, archivedChatItems, isProjectScope ? [] : archivedProjects, {
        onUnarchive: (id) => handleSetChatArchived(id, false),
        onOpen: handleLoadChat,
        ...createProjectArchiveActions(app, manager),
      }).open(),
    [
      app,
      manager,
      isProjectScope,
      archivedChatItems,
      archivedProjects,
      handleSetChatArchived,
      handleLoadChat,
    ]
  );

  const openChatIds = useManagerSetSnapshot(manager, (m) => m.getOpenChatIds());
  const runningChatIds = useRunningChatIds(manager);
  const attentionChatIds = useAttentionChatIds(manager);

  const navigatorDot = useNavigatorDot(manager, navigator.enabled);

  const {
    goHome: handleGoHome,
    openProjectHome: handleOpenProjectHome,
    enterProject: handleSelectProject,
  } = useMemo(() => projectNavigation(manager), [manager]);

  const handleProjectDeleted = useCallback(
    (deletedId: string) => leaveDeletedProject(manager, deletedId),
    [manager]
  );

  const [createAnchor, setCreateAnchor] = useState<HTMLElement | null>(null);
  const handleCreateProject = useCallback((anchorEl: HTMLElement) => {
    setCreateAnchor(anchorEl);
  }, []);

  const persistCreateProject = useCallback(
    async ({ name }: { name: string }) => {
      await createProjectAndEnter(app, manager, name);
      setCreateAnchor(null);
    },
    [app, manager]
  );

  const isLanding = !manager.getActiveSession()?.hasUserVisibleMessages();
  const isProjectLanding = isLanding && isProjectScope;

  const teammates = useAgentHomeTeammates(manager, customAgents, {
    sessionId,
    chatInputId,
    isLanding,
  });
  const recentChats = useAgentRecentChats(chatHistoryItems, teammates.agents, teammates.selected);
  const firstAgentBannerVisible = useFirstAgentBannerVisible(teammates.agents.length);
  const profile = useAgentHomeProfile({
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
  const openSavedChat = profile.openChat;

  const refreshContextForEmptyLanding = useCallback(async (): Promise<boolean> => {
    const active = manager.getActiveSession();
    if (!active || active.hasUserVisibleMessages()) return false;
    const draftEmpty =
      draft.input.trim() === "" &&
      draft.images.length === 0 &&
      draft.contextNotes.length === 0 &&
      draft.contextFolders.length === 0 &&
      draft.queue.length === 0;
    if (!draftEmpty) return false;
    try {
      await manager.replaceSessionInPlace(active.internalId, active.backendId);
      return true;
    } catch (e) {
      logError("[AgentMode] refresh landing context failed", e);
      return false;
    }
  }, [manager, draft]);

  const draftIsEmpty =
    draft.input.trim() === "" &&
    draft.images.length === 0 &&
    draft.contextNotes.length === 0 &&
    draft.contextFolders.length === 0 &&
    draft.queue.length === 0;
  const activeProjectLandingCaptureSignature = useMemo(() => {
    if (!isProjectScope) return null;
    const record = getCachedProjectRecordById(activeProjectId);
    return record ? getProjectLandingCaptureSignature(app, record) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- projects intentionally re-derives metadata read through the project cache
  }, [app, isProjectScope, activeProjectId, projects]);
  useRefreshEmptyLandingOnContextSourceChange({
    activeProjectId,
    signature: activeProjectLandingCaptureSignature,
    isLanding,
    draftEmpty: draftIsEmpty,
    refresh: refreshContextForEmptyLanding,
  });

  useEffect(() => {
    if (isLanding) void handleLoadChatHistory();
  }, [isLanding, handleLoadChatHistory, archivedProjectKey]);

  const [globalShelfTab, setGlobalShelfTab] = useHomeShelfTab(app, HOME_SHELF_TAB_STORAGE_KEY);
  const [projectShelfTab, setProjectShelfTab] = useHomeShelfTab(app, PROJECT_SHELF_TAB_STORAGE_KEY);

  const landingSections = useMemo<AgentHomeShelfSection[]>(
    () => [
      {
        id: "chats",
        icon: <MessageSquare className="tw-size-4" />,
        title: "Recent chats",
        renderBody: () => (
          <GlobalRecentChatsSection
            {...recentChats}
            onLoadChat={openSavedChat}
            onUpdateTitle={handleUpdateChatTitle}
            onDeleteChat={handleDeleteChat}
            onCloseSession={handleCloseSession}
            openChatIds={openChatIds}
            onOpenSourceFile={handleOpenSourceFile}
            onCopyChatLink={handleCopyHistoryChatLink}
            onSetChatPinned={handleSetChatPinned}
            onSetChatArchived={handleSetChatArchived}
            onDeleteChats={handleDeleteChats}
            onArchiveChats={handleArchiveChats}
            onViewArchived={handleViewArchived}
            getChatBookmarkState={getChatBookmarkState}
            onSetChatBookmarked={handleSetChatBookmarked}
            onLoadHistory={handleLoadChatHistorySafely}
            runningChatIds={runningChatIds}
            attentionChatIds={attentionChatIds}
            projectNamesById={projectNamesById}
            sortStrategy={settings.chatHistorySortStrategy}
          />
        ),
      },
      ...(isRelevantNotesPaneOpen
        ? []
        : [
            {
              id: "relevant-notes",
              icon: <FileSearch className="tw-size-4" />,
              title: "Relevant Notes",
              renderBody: () => (
                <RelevantNotesShelfPanel onPopOut={() => void plugin.activateRelevantNotesView()}>
                  <RelevantNotes
                    className={cn("[&>[data-relevant-notes-empty-state]]:tw-py-6")}
                    onAddToChat={(note) => void plugin.addNoteToActiveChat(note)}
                  />
                </RelevantNotesShelfPanel>
              ),
            },
          ]),
      {
        id: "projects",
        icon: <Folder className="tw-size-4" />,
        title: "Projects",
        count: activeProjects.length,
        renderBody: () => (
          <ProjectPickerList
            projects={activeProjects}
            onSelect={handleSelectProject}
            onCreate={handleCreateProject}
            app={app}
            onProjectDeleted={handleProjectDeleted}
            projectUsageTimestampsManager={projectUsageManager}
          />
        ),
      },
    ],
    [
      activeProjects,
      projectNamesById,
      recentChats,
      app,
      projectUsageManager,
      handleSelectProject,
      handleCreateProject,
      handleProjectDeleted,
      openSavedChat,
      handleUpdateChatTitle,
      handleDeleteChat,
      handleDeleteChats,
      handleArchiveChats,
      handleSetChatPinned,
      handleSetChatArchived,
      handleViewArchived,
      handleOpenSourceFile,
      handleCopyHistoryChatLink,
      getChatBookmarkState,
      handleSetChatBookmarked,
      handleLoadChatHistorySafely,
      openChatIds,
      handleCloseSession,
      runningChatIds,
      attentionChatIds,
      isRelevantNotesPaneOpen,
      plugin,
      settings.chatHistorySortStrategy,
    ]
  );

  const projectLandingSections = useMemo<AgentHomeShelfSection[]>(
    () => [
      {
        id: "project-files",
        icon: <Files className="tw-size-4" />,
        title: "Files",
        renderBody: () => <ProjectFilesView projectId={activeProjectId} canLink />,
      },
      {
        id: "project-chats",
        icon: <MessageSquare className="tw-size-4" />,
        title: "Recent chats",
        renderBody: () => (
          <GlobalRecentChatsSection
            {...recentChats}
            variant="project"
            onLoadChat={openSavedChat}
            onUpdateTitle={handleUpdateChatTitle}
            onDeleteChat={handleDeleteChat}
            onCloseSession={handleCloseSession}
            openChatIds={openChatIds}
            onOpenSourceFile={handleOpenSourceFile}
            onCopyChatLink={handleCopyHistoryChatLink}
            onSetChatPinned={handleSetChatPinned}
            onSetChatArchived={handleSetChatArchived}
            onDeleteChats={handleDeleteChats}
            onArchiveChats={handleArchiveChats}
            onViewArchived={handleViewArchived}
            getChatBookmarkState={getChatBookmarkState}
            onSetChatBookmarked={handleSetChatBookmarked}
            onLoadHistory={handleLoadChatHistorySafely}
            runningChatIds={runningChatIds}
            attentionChatIds={attentionChatIds}
            sortStrategy={settings.chatHistorySortStrategy}
          />
        ),
      },
    ],
    [
      recentChats,
      activeProjectId,
      openSavedChat,
      handleUpdateChatTitle,
      handleDeleteChat,
      handleDeleteChats,
      handleArchiveChats,
      handleSetChatPinned,
      handleSetChatArchived,
      handleViewArchived,
      handleOpenSourceFile,
      handleCopyHistoryChatLink,
      getChatBookmarkState,
      handleSetChatBookmarked,
      handleLoadChatHistorySafely,
      openChatIds,
      handleCloseSession,
      runningChatIds,
      attentionChatIds,
      settings.chatHistorySortStrategy,
    ]
  );

  const showProjectHero = isProjectLanding && !isOrphanedProject;
  const hero = (
    <AgentRoster
      agents={teammates.agents}
      selectedSlug={teammates.selected?.slug ?? null}
      onSelect={(slug) => void teammates.select(slug)}
      newAgent={teammates.newAgent}
      compact={shortPane}
      onOpenProfile={profile.open}
      onTogglePin={(agent) => {
        if (customAgents) void toggleAgentPin(customAgents, agent);
      }}
      needsSetup={teammates.needsSetup}
      locked={profile.lockedRoster}
      emptyHero={
        <AgentHomeHeading
          projectName={showProjectHero ? projectName : null}
          shortPane={shortPane}
          showBrandIcon={!teammates.newAgent}
        />
      }
    />
  );

  const headerProjectActions = activeProject
    ? projectRowActions({ app, project: activeProject })
    : undefined;

  return (
    <div
      ref={setRootEl}
      className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden"
    >
      <AgentChatHeader
        breadcrumb={
          isProjectScope ? (
            <AgentProjectHeader
              projectName={projectName}
              onOpenHome={handleOpenProjectHome}
              orphaned={isOrphanedProject}
              isProjectHome={isProjectLanding}
              menu={
                activeProject && {
                  app,
                  project: activeProject,
                  messages,
                  container: rootEl,
                  // The project home already shows the project's files, so only a chat gets Project info.
                  // https://github.com/Brevilabs/obsidian-copilot-private/issues/840
                  showInfo: !isProjectLanding,
                  onOpenSettings: headerProjectActions?.edit,
                  onRevealFolder: headerProjectActions?.reveal,
                }
              }
            />
          ) : undefined
        }
        onLeaveBreadcrumb={isProjectScope ? handleGoHome : undefined}
        onOpenCopilotSearch={safeAsyncHandler(() => plugin.openCopilotSearch())}
        onOpenSettings={(ownerWindow) => plugin.openCopilotSettings(ownerWindow)}
        navigatorOpen={navigator.open}
        navigatorDot={navigatorDot}
        onToggleNavigator={navigator.toggle}
      />
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">
        <AgentTabStrip
          manager={manager}
          agents={teammates.agents}
          onTabClick={profile.agent ? profile.leave : undefined}
        />
        {createAnchor && (
          <CreateProjectPanel
            anchorEl={createAnchor}
            onClose={() => setCreateAnchor(null)}
            onSave={persistCreateProject}
          />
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
            history={history}
            teammates={teammates}
            openProfile={profile.open}
            project={activeProject}
            projectFolderPath={projectFolderPath}
            projectMissing={isOrphanedProject}
            controls={{
              chatHistoryItems,
              onLoadHistory: handleLoadChatHistory,
              onLoadChat: openSavedChat,
              onUpdateChatTitle: handleUpdateChatTitle,
              onDeleteChat: handleDeleteChat,
              onCloseSession: handleCloseSession,
              openChatIds,
              runningChatIds,
              onOpenSourceFile: handleOpenSourceFile,
            }}
            suspendInputAutoFocus={navigator.open}
            // The project home's Files tab takes its own drops, so only the message box shows the attach
            // overlay there. https://github.com/Brevilabs/obsidian-copilot-private/issues/461
            dropOverlayOnInputOnly={isProjectLanding}
            aboveChat={
              <AgentHomeReleaseUpdate
                currentVersion={plugin.manifest.version}
                visible={isLanding && !isProjectLanding}
              />
            }
            renderStartScreen={(input) => (
              <AgentLandingStack
                compactHero={shortPane}
                hero={hero}
                composer={
                  <>
                    {input}
                    {!isProjectLanding && teammates.gate === "full" && firstAgentBannerVisible && (
                      <FirstAgentBanner
                        onCreate={teammates.openCreateDialog}
                        onDismiss={dismissFirstAgentBanner}
                      />
                    )}
                  </>
                }
                shelf={
                  isProjectLanding ? (
                    <AgentHomeShelf
                      key={activeProjectId}
                      sections={projectLandingSections}
                      activeSectionId={projectShelfTab}
                      onSectionSelect={setProjectShelfTab}
                    />
                  ) : (
                    <AgentHomeShelf
                      sections={landingSections}
                      activeSectionId={globalShelfTab}
                      onSectionSelect={setGlobalShelfTab}
                    />
                  )
                }
              />
            )}
          />
        )}
      </div>
    </div>
  );
};

export const AgentHome: React.FC<AgentHomeProps> = (props) => {
  return (
    <ChatInputProvider>
      <CustomAgentStoreContext.Provider value={props.customAgents}>
        <AgentHomeInternal {...props} />
      </CustomAgentStoreContext.Provider>
    </ChatInputProvider>
  );
};
