import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { RecentChatActions } from "@/agentMode/ui/RecentChatMenu";
import { useAgentChatIcon } from "@/agents/ui/useAgentRecentChats";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { useCustomAgents } from "@/agents/ui/useCustomAgents";
import { createProjectAndEnter } from "@/projects/ui/AgentProjectCreateForm";
import { leaveDeletedProject } from "@/projects/ui/AgentProjectRowActions";
import { ArchivedChatsModal, createProjectArchiveActions } from "@/agentMode/ui/ArchivedChatsModal";
import { useAgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useAttentionChatIds } from "@/agentMode/ui/hooks/useAttentionChatIds";
import { useHomeShelfTab } from "@/agentMode/ui/homeShelfPrefs";
import { useStoredIdSet } from "@/hooks/useStoredIdSet";
import { useManagerSetSnapshot } from "@/agentMode/ui/hooks/useManagerSetSnapshot";
import { useRunningChatIds } from "@/agentMode/ui/hooks/useRunningChatIds";
import { SessionsSidebarPanel } from "@/agentMode/navigator/ui/SessionsSidebarPanel";
import type { ActivityFilter } from "@/agentMode/navigator/ui/sessionsSidebarGroups";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { AGENT_CHAT_MODE } from "@/constants";
import { logError } from "@/logger";
import type CopilotPlugin from "@/main";
import { useActiveProjects, useArchivedProjects } from "@/projects/state";
import { Notice } from "obsidian";
import React, { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { debounce } from "@/utils/debounce";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import { resolveImageSrc } from "@/utils/vaultPath";
import { openChangedNote } from "@/agentMode/ui/openChangedNote";

export interface SessionsSidebarProps {
  manager: AgentSessionManager;
  plugin: CopilotPlugin;
  customAgents: CustomAgentStore | undefined;
  onClose: () => void;
}

export const SessionsSidebar: React.FC<SessionsSidebarProps> = ({
  manager,
  plugin,
  customAgents,
  onClose,
}) => {
  const {
    chatHistoryItems,
    archivedChatItems,
    loadChatHistory,
    loadChat,
    updateChatTitle,
    deleteChat,
    deleteChats,
    setChatPinned,
    setChatArchived,
    archiveChats,
    openSourceFile,
    copyChatLink,
    getChatBookmarkState,
    setChatBookmarked,
  } = useAgentHistoryControls(manager, plugin);
  const { app } = plugin;
  const agents = useCustomAgents(customAgents);
  const getChatIcon = useAgentChatIcon(agents);
  const getTeammate = useCallback(
    (item: ChatHistoryItem) => agents.find((agent) => agent.slug === item.agent),
    [agents]
  );
  const resolveReplyImage = useCallback((image: string) => resolveImageSrc(app, image), [app]);
  const openChangedFile = useCallback((path: string) => openChangedNote(app, path, false), [app]);
  const markRead = useCallback(
    (id: string) => {
      manager
        .markRead(id)
        .catch((error) => logError("[AgentMode] mark chat as read failed", error));
    },
    [manager]
  );
  const openChatIds = useManagerSetSnapshot(manager, (m) => m.getOpenChatIds());
  const runningChatIds = useRunningChatIds(manager);
  const waitingChatIds = useManagerSetSnapshot(manager, (m) => m.getWaitingChatIds());
  const attentionChatIds = useAttentionChatIds(manager);
  const activeChatIds = useManagerSetSnapshot(manager, (m) => m.getActiveChatIds());
  const subscribeToManager = useCallback((l: () => void) => manager.subscribe(l), [manager]);
  const getHistoryRevision = useCallback(() => manager.getHistoryRevision(), [manager]);
  const historyRevision = useSyncExternalStore(subscribeToManager, getHistoryRevision);
  const getActiveProjectId = useCallback(() => manager.getActiveProjectId(), [manager]);
  const activeProjectId = useSyncExternalStore(subscribeToManager, getActiveProjectId);
  const archivedProjects = useArchivedProjects();
  const archivedProjectKey = archivedProjects.map((project) => project.id).join("\n");
  const projects = useActiveProjects();
  const { ids: expandedProjectIds, toggle: toggleProject } = useStoredIdSet(
    app,
    "copilot:sessions-sidebar-expanded-projects:v1"
  );
  const { ids: collapsedGroups, toggle: toggleGroup } = useStoredIdSet(
    app,
    "copilot:sessions-sidebar-collapsed-groups:v1"
  );
  const { ids: projectOrder, replace: reorderProjects } = useStoredIdSet(
    app,
    "copilot:sessions-sidebar-project-order:v1"
  );
  // The drawer closes on every chat it opens, so Activity and its filter are kept per device and reopen as the user left them.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1062
  const [savedActivity, setSavedActivity] = useHomeShelfTab(
    app,
    "copilot:sessions-sidebar-activity:v1"
  );
  const [savedActivityFilter, setActivityFilter] = useHomeShelfTab(
    app,
    "copilot:sessions-sidebar-activity-filter:v1"
  );
  const activityOn = savedActivity === "on";
  const activityFilter: ActivityFilter = savedActivityFilter === "unread" ? "unread" : "all";
  const toggleActivity = useCallback(
    () => setSavedActivity(activityOn ? "off" : "on"),
    [activityOn, setSavedActivity]
  );

  // The saved list changes when a chat starts, finishes, is renamed or deleted, or when a project's archive state changes.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/801
  useEffect(() => {
    void loadChatHistory();
  }, [loadChatHistory, openChatIds, runningChatIds, archivedProjectKey, historyRevision]);

  // Pins, archives and note renames made in the landing lists land in the chat note's frontmatter, and a reload
  // before Obsidian re-reads that note would still list the old state.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/801
  // A burst of chat notes (a Sync download) reloads once, not once per note.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/808
  useEffect(() => {
    const reload = debounce(() => void loadChatHistory(), 500, { leading: true });
    const ref = plugin.app.metadataCache.on("changed", (_file, _data, cache) => {
      if (cache.frontmatter?.mode === AGENT_CHAT_MODE) reload();
    });
    return () => {
      plugin.app.metadataCache.offref(ref);
      reload.cancel();
    };
  }, [plugin, loadChatHistory]);

  // New chat starts where the user is, so inside a project it adds a project chat as the tab strip's + does.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  const handleNewChat = useCallback(async () => {
    if (manager.getIsStarting()) return;
    onClose();
    try {
      await manager.createSession();
      await plugin.activateAgentView();
    } catch (e) {
      logError("[AgentMode] sidebar new chat failed", e);
      new Notice("Failed to start a new chat. Please try again.");
    }
  }, [manager, plugin, onClose]);

  const handleOpenProject = useCallback(
    async (projectId: string) => {
      onClose();
      try {
        await manager.openProjectLanding(projectId);
        await plugin.activateAgentView();
      } catch (e) {
        logError("[AgentMode] sidebar open project failed", e);
        new Notice("Failed to open project. Please try again.");
      }
    },
    [manager, plugin, onClose]
  );

  const handleCreateProject = useCallback(
    async (name: string) => {
      await createProjectAndEnter(app, manager, name);
      onClose();
      await plugin.activateAgentView();
    },
    [app, manager, plugin, onClose]
  );

  const handleCloseSession = useCallback(
    async (id: string) => {
      try {
        await manager.closeChatSession(id);
      } catch (error) {
        logError("[AgentMode] close chat session failed", error);
        new Notice(
          `Could not shut down chat: ${error instanceof Error ? error.message : "Try again."}`
        );
      }
    },
    [manager]
  );

  const actions = useMemo<RecentChatActions>(
    () => ({
      onUpdateTitle: updateChatTitle,
      onCopyChatLink: copyChatLink,
      getChatBookmarkState,
      onSetChatBookmarked: setChatBookmarked,
      onDeleteChat: deleteChat,
      onOpenSourceFile: (id) => void openSourceFile(id),
      onCloseSession: handleCloseSession,
      onSetChatPinned: setChatPinned,
      onSetChatArchived: setChatArchived,
      onDeleteChats: deleteChats,
      onArchiveChats: archiveChats,
    }),
    [
      updateChatTitle,
      copyChatLink,
      getChatBookmarkState,
      setChatBookmarked,
      deleteChat,
      openSourceFile,
      handleCloseSession,
      setChatPinned,
      setChatArchived,
      deleteChats,
      archiveChats,
    ]
  );

  const handleOpenChat = useCallback(
    async (id: string) => {
      onClose();
      await loadChat(id);
    },
    [loadChat, onClose]
  );

  const handleViewArchived = useCallback(() => {
    const projectActions = createProjectArchiveActions(app, manager);
    new ArchivedChatsModal(app, archivedChatItems, archivedProjects, {
      onUnarchive: (id) => setChatArchived(id, false),
      onOpen: handleOpenChat,
      ...projectActions,
      onOpenProject: async (id) => {
        onClose();
        await projectActions.onOpenProject(id);
        await plugin.activateAgentView();
      },
    }).open();
  }, [
    app,
    plugin,
    manager,
    archivedChatItems,
    archivedProjects,
    setChatArchived,
    handleOpenChat,
    onClose,
  ]);

  const handleProjectDeleted = useCallback(
    (deletedId: string) => leaveDeletedProject(manager, deletedId),
    [manager]
  );

  return (
    <SessionsSidebarPanel
      items={chatHistoryItems}
      getIcon={getChatIcon}
      projects={projects}
      expandedProjectIds={expandedProjectIds}
      projectOrder={projectOrder}
      activeProjectId={activeProjectId}
      openChatIds={openChatIds}
      actions={actions}
      onToggleProject={toggleProject}
      onReorderProjects={reorderProjects}
      onOpenProject={safeAsyncHandler(handleOpenProject)}
      onCreateProject={handleCreateProject}
      collapsedGroups={collapsedGroups}
      onToggleGroup={toggleGroup}
      onProjectDeleted={handleProjectDeleted}
      onViewArchived={handleViewArchived}
      activeChatIds={activeChatIds}
      runningChatIds={runningChatIds}
      waitingChatIds={waitingChatIds}
      attentionChatIds={attentionChatIds}
      onNewChat={safeAsyncHandler(handleNewChat)}
      onOpenChat={safeAsyncHandler(handleOpenChat)}
      onClose={onClose}
      getTeammate={getTeammate}
      resolveImageSrc={resolveReplyImage}
      onOpenFile={openChangedFile}
      onMarkRead={markRead}
      activityOn={activityOn}
      onToggleActivity={toggleActivity}
      activityFilter={activityFilter}
      onActivityFilterChange={setActivityFilter}
    />
  );
};
