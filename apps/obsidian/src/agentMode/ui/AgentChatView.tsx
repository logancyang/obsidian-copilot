import { useChatRelevantNotesContext } from "@/agentMode/ui/hooks/useChatRelevantNotesContext";
import type { AgentChatMessage } from "@/agentMode/session/types";
import AgentChatMessages from "@/agentMode/ui/AgentChatMessages";
import { ChatQuotePopover, type OpenedChatQuote } from "@/agentMode/ui/ChatQuotePopover";
import { AgentChatControls } from "@/agentMode/ui/AgentChatControls";
import { AgentChatInput } from "@/agentMode/ui/AgentChatInput";
import { OpenQuoteIdContext } from "@/components/chat-components/ContextBadges";
import { openReportIssueModal } from "@/agentMode/ui/ReportIssueModal";
import { formatChatReportNote } from "@/agentMode/session/feedback/feedbackOffer";
import AgentContextMeter from "@/agentMode/ui/AgentContextMeter";
import { AgentModeStatus } from "@/agentMode/ui/AgentModeStatus";
import { AgentStatusCard } from "@/agentMode/ui/AgentStatusCard";
import { ConnectorsAttentionBanner } from "@/agentMode/ui/ConnectorsAttentionBanner";
import { AgentTasksProvider } from "@/agentMode/ui/AgentTasksContext";
import { QueuedMessageList } from "@/agentMode/ui/QueuedMessageList";
import { RunningTasksIndicator } from "@/agentMode/ui/RunningTasksIndicator";
import { TaskDetailView } from "@/agentMode/ui/TaskDetailView";
import { runningTasks, taskDisplayStatus } from "@/agentMode/ui/taskDisplay";
import { useAgentChatRuntimeState } from "@/agentMode/ui/hooks/useAgentChatRuntimeState";
import type { AgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useIsChatArchived } from "@/agentMode/ui/hooks/useIsChatArchived";
import { useAgentInputDrafts } from "@/agentMode/ui/hooks/useAgentInputDrafts";
import { useChatInputAutoFocus } from "@/agentMode/ui/hooks/useChatInputAutoFocus";
import { useComposerFocusAfterLandingSend } from "@/agentMode/ui/hooks/useComposerFocusAfterLandingSend";
import { useComposerFocusAfterNewChat } from "@/agentMode/ui/hooks/useComposerFocusAfterNewChat";
import { useComposerFocusAfterTaskView } from "@/agentMode/ui/hooks/useComposerFocusAfterTaskView";
import { useAgentModelPicker } from "@/agentMode/ui/useAgentModelPicker";
import { useAgentModePicker } from "@/agentMode/ui/useAgentModePicker";
import { useSessionBackendDescriptor } from "@/agentMode/ui/useBackendDescriptor";
import { agentSetupReason } from "@/agents/agentMode/agentChats";
import { findRun } from "@/agents/agentMode/agentRelays";
import { ChatAskedAgentView } from "@/agents/agentMode/ui/AskedAgentView";
import { chatRunningAgents } from "@/agents/agentMode/ui/RunningAgents";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import type { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
import {
  ChatAgentsContext,
  ChatRunsContext,
  useChatAgentsValue,
  type RunRef,
} from "@/agents/ui/chatAgents";
import {
  LockedAgentChat,
  unlockCustomAgents,
  useReadOnlyChatAgent,
} from "@/agents/ui/LockedAgentNotices";
import { agentComposerHint, type AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import type { AgentChatBackend } from "@/agentMode/session/AgentChatBackend";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { type ProjectConfig } from "@/aiParams";
import { AppContext } from "@/context";
import { useChatFileDrop } from "@/hooks/useChatFileDrop";
import { cn } from "@/lib/utils";
import { logError, logWarn } from "@/logger";
import type CopilotPlugin from "@/main";
import { useSettingsValue } from "@/settings/model";
import { Notice } from "obsidian";
import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";

export type AgentChatViewControls = Pick<
  React.ComponentProps<typeof AgentChatControls>,
  | "chatHistoryItems"
  | "onLoadHistory"
  | "onLoadChat"
  | "onUpdateChatTitle"
  | "onDeleteChat"
  | "onCloseSession"
  | "openChatIds"
  | "runningChatIds"
  | "onOpenSourceFile"
  | "onRenameChat"
  | "onShutDownChat"
  | "className"
>;

export interface AgentChatViewProps {
  backend: AgentChatBackend;
  sessionId: string;
  chatInputId: string;
  manager: AgentSessionManager;
  plugin: CopilotPlugin;
  customAgents: CustomAgentStore | undefined;
  hiddenAgentChats: HiddenAgentChats | undefined;
  onSaveChat: (saveAsNote: () => Promise<void>) => void;
  updateUserMessageHistory: (newMessage: string) => void;
  container: HTMLElement | null;
  history: AgentHistoryControls;
  teammates: AgentHomeTeammates;
  openProfile: (slug: string) => void;
  project: ProjectConfig | undefined;
  projectFolderPath: string | undefined;
  projectMissing: boolean;
  hintProjectName?: string;
  projectControl?: (messages: readonly AgentChatMessage[]) => React.ReactNode;
  controls: AgentChatViewControls;
  dropOverlayOnInputOnly: boolean;
  composerClassName?: string;
  aboveChat?: React.ReactNode;
  topBar?: (
    startNewChat: () => Promise<void>,
    inputBoxRef: React.RefObject<HTMLDivElement>
  ) => React.ReactNode;
  renderStartScreen?: (input: React.ReactNode) => React.ReactNode;
  startScreen?: React.ReactNode;
  archivedChatIds?: ReadonlySet<string>;
}

export function AgentChatView({
  backend,
  sessionId,
  chatInputId,
  manager,
  plugin,
  customAgents,
  hiddenAgentChats,
  onSaveChat,
  updateUserMessageHistory,
  container,
  history,
  teammates,
  openProfile,
  project,
  projectFolderPath,
  projectMissing,
  hintProjectName,
  projectControl,
  controls,
  dropOverlayOnInputOnly,
  composerClassName,
  aboveChat,
  topBar,
  renderStartScreen,
  startScreen,
  archivedChatIds,
}: AgentChatViewProps) {
  const appContext = useContext(AppContext);
  const app = plugin.app || appContext;
  const settings = useSettingsValue();
  const draft = useAgentInputDrafts({ store: manager.drafts, chatInputId });

  useChatInputAutoFocus();

  const {
    messages,
    isStarting,
    isTurnInFlight,
    hasPendingPlanPermission,
    currentPlan,
    pendingToolPermissions,
    pendingAskUserQuestions,
    chatStates,
    queuedPrompts,
    tasks,
    isReplyRunning,
  } = useAgentChatRuntimeState(backend);
  const isLoading = draft.loading || isTurnInFlight;
  const replyRunning = draft.loading || isReplyRunning;

  const [transcriptEl, setTranscriptEl] = useState<HTMLDivElement | null>(null);
  const [openedTask, setOpenedTask] = useState<{ sessionId: string; toolCallId: string } | null>(
    null
  );
  const handleOpenTask = useCallback(
    (toolCallId: string) => setOpenedTask({ sessionId, toolCallId }),
    [sessionId]
  );
  const handleStopTask = useCallback(
    (taskId: string) => {
      backend.stopTask(taskId).catch((e: unknown) => logWarn("[AgentMode] stop task failed", e));
    },
    [backend]
  );
  const detailTask =
    openedTask?.sessionId === sessionId
      ? tasks.find((task) => task.toolCallId === openedTask.toolCallId)
      : undefined;
  const [openedRun, setOpenedRun] = useState<{ sessionId: string; run: RunRef } | null>(null);
  const handleOpenRun = useCallback((run: RunRef) => setOpenedRun({ sessionId, run }), [sessionId]);
  const detailRun =
    openedRun?.sessionId === sessionId ? findRun(messages, openedRun.run) : undefined;
  const hasRun = useCallback((run: RunRef) => findRun(messages, run) !== undefined, [messages]);
  const detailOpen = detailTask !== undefined || detailRun !== undefined;
  const markTaskViewClosedByUser = useComposerFocusAfterTaskView(detailOpen);
  const handleCloseTask = useCallback(() => {
    markTaskViewClosedByUser();
    setOpenedTask(null);
    setOpenedRun(null);
  }, [markTaskViewClosedByUser]);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const inputBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onSaveChat(async () => {
      await manager.saveActiveSession();
    });
  }, [onSaveChat, manager]);

  const handleSaveAsNote = useCallback(async () => {
    try {
      const result = await manager.saveActiveSession();
      if (result) {
        new Notice("Chat saved as note.");
      } else {
        new Notice("Nothing to save yet.");
      }
    } catch (error) {
      logError("[AgentMode] manual save failed", error);
      new Notice("Failed to save chat as note. Check the Copilot log for details.");
    }
  }, [manager]);

  const focusAfterNewChat = useComposerFocusAfterNewChat(sessionId);
  const startNewChat = useCallback(async () => {
    if (manager.getIsStarting()) return;
    const active = manager.getActiveSession();
    if (!active || !active.hasUserVisibleMessages()) return;
    focusAfterNewChat();
    try {
      await manager.startNewChatInPlace(active.internalId, active.backendId);
    } catch (e) {
      logError("[AgentMode] new chat failed", e);
      new Notice("Failed to start a new chat. Please try again.");
    }
  }, [manager, focusAfterNewChat]);
  const handleNewChat = useCallback(() => void startNewChat(), [startNewChat]);

  const handleContinueFrom = useCallback(
    (messageId: string) =>
      manager.continueChatFrom(sessionId, messageId).catch((e) => {
        logError("[AgentMode] continue in a new chat failed", e);
        new Notice("Failed to continue in a new chat. Please try again.");
      }),
    [manager, sessionId]
  );

  const descriptor = useSessionBackendDescriptor(manager);
  const handleInstall = useCallback(() => {
    descriptor.openInstallUI(plugin.app, plugin.manifest);
  }, [descriptor, plugin]);

  useEffect(() => {
    if (projectMissing) new Notice("This project no longer exists.");
  }, [projectMissing]);

  const modelPickerOverride = useAgentModelPicker(manager);
  const modePickerOverride = useAgentModePicker(manager);

  const handleCycleMode = useCallback(() => {
    if (!modePickerOverride || modePickerOverride.disabled) return;
    const { options, value, onChange } = modePickerOverride;
    if (options.length === 0) return;
    const currentIdx = options.findIndex((o) => o.value === value);
    const next = options[(currentIdx + 1) % options.length];
    if (next.value !== value) onChange(next.value);
  }, [modePickerOverride]);

  useChatRelevantNotesContext(app, container, chatInputId, draft, messages, project);

  const { setContextFolders, setQuotes } = draft;
  const [openedQuote, setOpenedQuote] = useState<OpenedChatQuote | null>(null);
  const openQuoteFromBadge = useCallback(
    (id: string, badge: HTMLElement) => {
      // A note quote's comment opens over its passage in the note when an editing pane shows it, the way a chat-reply quote's opens at its passage in the reply. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
      if (!plugin.openNoteQuoteAtPassage?.(id)) setOpenedQuote({ id, badge });
    },
    [plugin]
  );
  const addContextFolders = useCallback(
    (folderPaths: string[]) =>
      setContextFolders((previous) => [...new Set([...previous, ...folderPaths])]),
    [setContextFolders]
  );

  const { isDragActive } = useChatFileDrop({
    app,
    contextNotes: draft.contextNotes,
    setContextNotes: draft.setContextNotes,
    selectedImages: draft.images,
    onAddImage: draft.addImages,
    containerRef: chatContainerRef,
    acceptAnyFileType: true,
    projectFolderPath,
    onAddFolders: addContextFolders,
  });

  const isLanding = !manager.getActiveSession()?.hasUserVisibleMessages();
  const isProjectLanding = isLanding && (project !== undefined || projectMissing);
  useComposerFocusAfterLandingSend(sessionId, isLanding);

  const { selected, switching, needsSetup, gate: customAgentsGate } = teammates;
  const chatAgents = useChatAgentsValue(customAgents, selected?.slug ?? null, {
    openRun: handleOpenRun,
    needsSetup,
    openProfile,
  });
  const dropOverlay = isDragActive && (
    <div className="tw-pointer-events-none tw-absolute tw-inset-0 tw-z-modal tw-flex tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-dashed tw-bg-primary tw-opacity-80">
      <span>Drop files here...</span>
    </div>
  );

  const hasChatMovedFrom = useCallback(
    (from: AgentChatBackend) =>
      manager.getActiveSession()?.chatInputId === chatInputId &&
      manager.getActiveChatUIState() !== from,
    [manager, chatInputId]
  );

  const composerNode = (
    <ChatAgentsContext.Provider value={chatAgents}>
      <OpenQuoteIdContext.Provider value={openedQuote?.id ?? null}>
        <AgentChatInput
          backend={backend}
          chatInputId={chatInputId}
          draft={draft}
          app={app}
          updateUserMessageHistory={updateUserMessageHistory}
          // A message sent while a picked agent's chat is still starting would reach the chat it replaces, so it waits for the agent the home shows.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/588
          isStarting={isStarting || switching}
          isLoading={isLoading}
          isReplyRunning={replyRunning}
          queuedPrompts={queuedPrompts}
          acceptsMidTurnMessages={backend.acceptsMidTurnMessages()}
          hasPendingPlanPermission={hasPendingPlanPermission}
          modelPickerOverride={modelPickerOverride ?? undefined}
          modePickerOverride={modePickerOverride ?? undefined}
          onCycleMode={handleCycleMode}
          disabled={projectMissing}
          projectFolderPath={projectFolderPath}
          hasChatMovedFrom={hasChatMovedFrom}
          placeholder={agentComposerHint(selected, hintProjectName)}
          onSelectedTextClick={openQuoteFromBadge}
          className={composerClassName}
          boxRef={inputBoxRef}
        />
      </OpenQuoteIdContext.Provider>
    </ChatAgentsContext.Provider>
  );

  const chatSetupProblem = selected && needsSetup.get(selected.slug);
  const lockedChatAgent = useReadOnlyChatAgent(selected, isLoading, !!chatSetupProblem);

  const { queue: heldMessages, setQueue: setHeldMessages } = draft;
  const handleRemoveHeldMessage = useCallback(
    (id: string) => setHeldMessages((queue) => queue.filter((m) => m.id !== id)),
    [setHeldMessages]
  );
  const handleWithdrawMessage = useCallback(
    (id: string) => {
      backend.withdrawMessage(id).catch((e: unknown) => logError("[AgentMode] withdraw failed", e));
    },
    [backend]
  );
  const handleSendWaitingNow = useCallback(() => {
    backend.sendWaitingNow().catch((e: unknown) => logError("[AgentMode] send now failed", e));
  }, [backend]);
  // The controls bar sits directly above the composer, so pending messages list above both. https://github.com/Brevilabs/obsidian-copilot-private/issues/749
  const queuedMessagesNode =
    queuedPrompts.length > 0 || heldMessages.length > 0 ? (
      <QueuedMessageList
        delivering={queuedPrompts}
        held={heldMessages}
        onRemove={handleRemoveHeldMessage}
        onWithdraw={backend.canWithdrawMessages() ? handleWithdrawMessage : undefined}
        onSendNow={replyRunning ? handleSendWaitingNow : undefined}
      />
    ) : null;

  const activeSession = manager.getSession(sessionId);
  const runningAgents = chatRunningAgents({
    messages,
    chat: activeSession,
    hiddenChats: hiddenAgentChats,
    agents: chatAgents.agents,
    taskCount: runningTasks(tasks).length,
    onOpen: (run) => handleOpenRun({ runId: run.id }),
    gate: customAgentsGate,
  });
  const { getChatBookmarkState, openSourceFile, setActiveChatArchived, setActiveChatBookmarked } =
    history;
  const getActiveChatBookmarkState = useCallback(
    () => getChatBookmarkState(manager.getSessionSourcePath(sessionId)),
    [getChatBookmarkState, manager, sessionId]
  );
  const activeSourcePath = manager.getSessionSourcePath(sessionId);
  // The new home also archives a chat for its age, which leaves no mark in the chat's note.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
  const activeChatArchived =
    useIsChatArchived(activeSourcePath) ||
    manager.getSessionChatIds(sessionId).some((id) => archivedChatIds?.has(id));
  const handleOpenChatNote = activeSourcePath ? () => openSourceFile(activeSourcePath) : undefined;
  const handleCopyChatLink = () =>
    plugin.copyChatLink(async () => {
      // A native session link only opens on this device: https://github.com/Brevilabs/obsidian-copilot-private/issues/601
      return (await manager.saveActiveSession())?.path ?? "";
    });

  const handleReportError = () => {
    const evidence = activeSession?.getReportEvidence();
    openReportIssueModal(plugin, {
      activeBackend: evidence?.backendId ?? settings.agentMode.activeBackend,
      initialNote: evidence ? formatChatReportNote(evidence) : undefined,
      preselectAllSources: true,
    });
  };

  return (
    <div ref={chatContainerRef} className="tw-flex tw-size-full tw-flex-col tw-overflow-hidden">
      <div className="tw-h-full">
        <div className="tw-relative tw-flex tw-h-full tw-flex-col">
          {aboveChat}
          {!isLanding && topBar?.(startNewChat, inputBoxRef)}
          {!dropOverlayOnInputOnly && dropOverlay}
          <div
            className={
              isLanding && renderStartScreen
                ? "tw-flex tw-size-full tw-flex-col tw-overflow-y-auto tw-px-2"
                : "tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden"
            }
            data-agent-landing={
              isProjectLanding ? "project" : isLanding ? "global" : "conversation"
            }
          >
            <AgentModeStatus manager={manager} plugin={plugin} onInstallClick={handleInstall} />
            <ConnectorsAttentionBanner manager={plugin.connectionManager} />
            {/* A quoted note excerpt can sit in a chat that has no messages yet, so its comment form opens from the badge on the landing composer too. https://github.com/Brevilabs/obsidian-copilot-private/issues/1099 */}
            <ChatQuotePopover
              scopeEl={transcriptEl}
              container={container}
              quotes={draft.quotes}
              setQuotes={setQuotes}
              opened={openedQuote}
              onOpenedChange={setOpenedQuote}
            />
            {/* An archived chat stays open, so the chat says so and offers the way back to the lists.
              https://github.com/Brevilabs/obsidian-copilot-private/issues/968 */}
            {!isLanding && activeChatArchived && (
              <AgentStatusCard
                layout="row"
                message="This chat is archived."
                action={{
                  label: "Unarchive",
                  onClick: () => safeAsyncHandler(setActiveChatArchived)(false),
                }}
              />
            )}
            {isLanding && renderStartScreen ? (
              renderStartScreen(
                <>
                  {queuedMessagesNode}
                  {dropOverlayOnInputOnly ? (
                    <div className="tw-relative">
                      {composerNode}
                      {dropOverlay}
                    </div>
                  ) : (
                    composerNode
                  )}
                </>
              )
            ) : (
              <AgentTasksProvider tasks={tasks} openTask={handleOpenTask}>
                {detailTask ? (
                  <TaskDetailView
                    task={detailTask}
                    status={taskDisplayStatus(detailTask, pendingToolPermissions)}
                    messages={backend.getTaskMessages(detailTask.toolCallId)}
                    app={app}
                    onBack={handleCloseTask}
                    chatAwaitsAnswer={
                      pendingToolPermissions.length > 0 || pendingAskUserQuestions.length > 0
                    }
                  />
                ) : detailRun ? (
                  <ChatAskedAgentView
                    run={detailRun}
                    chat={activeSession}
                    hiddenChats={hiddenAgentChats}
                    messages={messages}
                    agents={chatAgents.agents}
                    app={app}
                    onBack={handleCloseTask}
                  />
                ) : null}
                {/* The chat stays laid out, invisible, under a task's view: hiding it with display none collapses its scroller, which then jumps to the end on Back. https://github.com/Brevilabs/obsidian-copilot-private/issues/749 */}
                <div
                  ref={setTranscriptEl}
                  className={cn(
                    "tw-flex tw-min-h-0 tw-flex-1 tw-flex-col",
                    detailOpen && "tw-invisible tw-absolute tw-inset-0"
                  )}
                >
                  {/* The start screen takes the messages' place, so the first message leaves the input where it is, cursor and all.
                    https://github.com/Brevilabs/obsidian-copilot-private/issues/1132 */}
                  {isLanding ? (
                    startScreen
                  ) : (
                    <ChatAgentsContext.Provider value={chatAgents}>
                      <ChatRunsContext.Provider value={hasRun}>
                        <AgentChatMessages
                          sourcePath={activeSourcePath}
                          key={sessionId}
                          messages={messages}
                          plugin={plugin}
                          currentPlan={currentPlan}
                          pendingToolPermissions={pendingToolPermissions}
                          pendingAskUserQuestions={pendingAskUserQuestions}
                          chatBackend={backend}
                          isLoading={isLoading}
                          chatStates={chatStates}
                          onContinueFrom={handleContinueFrom}
                        />
                      </ChatRunsContext.Provider>
                    </ChatAgentsContext.Provider>
                  )}
                  {queuedMessagesNode}
                  {!isLanding && (
                    <AgentChatControls
                      {...controls}
                      // Shutting down the chat on screen would show another running chat in its place, so a new chat comes first.
                      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
                      onShutDownChat={
                        controls.onShutDownChat &&
                        (() => void startNewChat().then(controls.onShutDownChat))
                      }
                      onCopyChatLink={
                        activeSession?.hasUserVisibleMessages() ? handleCopyChatLink : undefined
                      }
                      getChatBookmarkState={
                        activeSession?.hasUserVisibleMessages()
                          ? getActiveChatBookmarkState
                          : undefined
                      }
                      onSetChatBookmarked={setActiveChatBookmarked}
                      chatArchived={activeChatArchived}
                      onSetChatArchived={
                        activeSession?.hasUserVisibleMessages() ? setActiveChatArchived : undefined
                      }
                      onOpenChatNote={handleOpenChatNote}
                      onReportError={handleReportError}
                      onNewChat={handleNewChat}
                      onSaveAsNote={handleSaveAsNote}
                      usageMeter={<AgentContextMeter backend={backend} />}
                      tasksIndicator={
                        <>
                          {projectControl?.(messages)}
                          <RunningTasksIndicator
                            tasks={tasks}
                            permissions={pendingToolPermissions}
                            onOpenTask={handleOpenTask}
                            onStopTask={backend.canStopTasks() ? handleStopTask : undefined}
                            container={container}
                            runs={runningAgents}
                          />
                        </>
                      }
                    />
                  )}
                  {!isLanding && lockedChatAgent ? (
                    <LockedAgentChat
                      name={lockedChatAgent.name}
                      onNewChat={handleNewChat}
                      onUnlock={(ownerWindow) => unlockCustomAgents(app, ownerWindow)}
                      setup={
                        customAgentsGate !== "locked" && chatSetupProblem
                          ? {
                              reason: agentSetupReason(lockedChatAgent.name, chatSetupProblem),
                              onOpenProfile: () => openProfile(lockedChatAgent.slug),
                            }
                          : undefined
                      }
                    />
                  ) : (
                    composerNode
                  )}
                </div>
              </AgentTasksProvider>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
