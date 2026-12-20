import { isCompactCommand } from "@/commands/compactCommand";
import { withoutAgentChats } from "@/agents/agentMentions";
import { toolsUsedLines } from "@/agentMode/session/conversationHistory";
import { getVaultBase } from "@/utils/vaultPath";
import type {
  AgentChatMessage,
  AgentMcpServer,
  BackendState,
  SessionUsage,
} from "@/agentMode/session/types";
import {
  NO_SAVED_CHAT_STATES,
  type ChatExtension,
  type SavedChatStates,
} from "@/agentMode/session/chatExtension";
import {
  isEmptyTaskState,
  MAX_SIDECAR_CHARS,
  stringifyTaskState,
  taskStateSignature,
  type PersistedTaskState,
} from "@/agentMode/session/taskPersistence";
import type { CopilotMcpServer, FindCallingChat } from "@/agentMode/session/copilotMcpServer";
import { refreshLatestVersion } from "@/hooks/useLatestVersion";
import { resolveEffort } from "@/lib/model-effort";
import { logError, logInfo, logWarn } from "@/logger";
import { AgentChatUIState, type TeammateAccess } from "@/agentMode/session/AgentChatUIState";
import {
  AgentInputDraftStore,
  type AgentInputDraft,
} from "@/agentMode/session/AgentInputDraftStore";
import {
  getSettings,
  setSettings,
  subscribeToSettingsChange,
  type CopilotSettings,
} from "@/settings/model";
import { buildProjectContext } from "@/projects/projectContextBlock";
import { err2String } from "@/utils";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import {
  fileToHistoryItem,
  parseChatTimestamp,
  readChatPathProjectId,
} from "@/utils/chatHistoryUtils";
import { readFrontmatterViaAdapter } from "@/utils/vaultAdapterUtils";
import type { QuoteContext } from "@/types/message";
import { App, FileSystemAdapter, Notice, Platform, TFile } from "obsidian";
import { v4 as uuidv4 } from "uuid";
import { AgentSession, ATTENTION_TRIGGER_STATUSES } from "./AgentSession";
import { summarizeLastMessage, summarizeTurnEnd } from "./chatReply";
import type { AgentChatPersistenceManager, LoadedAgentChat } from "./AgentChatPersistenceManager";
import type { AgentModelPreloader } from "./AgentModelPreloader";
import { buildNativeChatId, parseNativeChatId } from "@/utils/nativeChatId";
import { CHAT_AGENT_VIEWTYPE, USER_SENDER } from "@/constants";
import { playNotificationSound } from "@/utils/notificationSound";
import type { RecentUsageManager } from "@/utils/recentUsageManager";
import type { AgentSessionIndex, AgentSessionIndexEntry } from "./AgentSessionIndex";
import {
  deriveChatTitleFromMessages,
  mergeChatHistoryItems,
  type MarkdownChatEntry,
} from "./chatHistoryMerge";
import { MethodUnsupportedError } from "./errors";
import { replayPersistedMode } from "./replayPersistedMode";
import { applyModeSpec } from "./modeApply";
import { modelCatalogSignature } from "./translateBackendState";
import { GLOBAL_SCOPE, type ProjectScopeId } from "./scope";
import { EVERY_CHAT_SCOPE } from "./types";
import { OrphanedProjectError, pickScopeNeighbor, resolveScopeCwd } from "./sessionScope";
import {
  getCachedProjectRecordById,
  getCachedProjectRecords,
  subscribeToProjectRecords,
} from "@/projects/state";
import type { ProjectFileRecord } from "@/projects/type";
import { getProjectContextSignature } from "@/projects/projectContextSignature";
import { ProjectContentTracker } from "@/projects/projectContentTracker";
import { buildProjectContextUpdatesBlock } from "@/context/contextUpdatesBlockBuilder";
import { ensureAgentsFileForDiscovery } from "@/instructions/agentsFile";
import { moveProjectPromptToAgentsFile } from "@/projects/moveProjectPrompt";
import { getProjectAnchorFromConfigPath } from "@/projects/projectPaths";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import type {
  AgentQuestionAnswers,
  AskUserQuestionPrompt,
  BackendDescriptor,
  BackendId,
  BackendModelCatalog,
  BackendProcess,
  ChatReply,
  CopilotMode,
  EffortOption,
  LoadSessionInput,
  LoadSessionOutput,
  ModeApplySpec,
  ModelSelection,
  SessionAgent,
  SessionEvent,
  PermissionDecision,
  PermissionPrompt,
  SessionId,
  TurnFileChange,
} from "./types";
import type { BackendStartServices } from "./descriptor";

const AUTOSAVE_DEBOUNCE_MS = 500;
export const IDLE_SESSION_SHUTDOWN_MS = 60 * 60_000;

export const MAX_LOADED_SESSIONS = 5;

function sessionRefFromFrontmatter(
  frontmatter: Record<string, unknown> | undefined
): { backendId: BackendId; sessionId: string } | null {
  const backendId = typeof frontmatter?.backendId === "string" ? frontmatter.backendId.trim() : "";
  const sessionId = typeof frontmatter?.sessionId === "string" ? frontmatter.sessionId.trim() : "";
  if (!backendId || !sessionId) return null;
  return { backendId, sessionId };
}

const EMPTY_SESSIONS = Object.freeze([]) as unknown as AgentSession[];
const EMPTY_HISTORY_ITEMS = Object.freeze([]) as unknown as ChatHistoryItem[];
const EMPTY_RECENT_CHAT_IDS: ReadonlySet<string> = new Set();
const NO_CHAT_IDS: readonly string[] = Object.freeze([]);
const EMPTY_CHAT_INPUT_IDS: readonly string[] = Object.freeze([]);
const EMPTY_MCP_SERVERS: ReadonlyArray<AgentMcpServer> = Object.freeze([]);

const RESUMED_SESSION_BEHIND_EPOCH = -1;

function hasUnsentInput(draft: AgentInputDraft | undefined): boolean {
  return (
    !!draft &&
    (draft.input.trim() !== "" ||
      draft.images.length > 0 ||
      draft.contextNotes.length > 0 ||
      draft.contextFolders.length > 0 ||
      draft.quotes.length > 0 ||
      draft.queue.length > 0)
  );
}

function hasRunningTask(session: AgentSession): boolean {
  return session.getTasks().some((task) => task.status === "running");
}

function isResponding(session: AgentSession): boolean {
  return session.getStatus() === "running" || hasRunningTask(session);
}

function isWaitingOnUser(session: AgentSession): boolean {
  return session.getStatus() === "awaiting_permission";
}

function isIdle(session: AgentSession): boolean {
  return !isResponding(session) && !isWaitingOnUser(session) && !session.getNeedsAttention();
}

// A subagent ends its own work, but a background command such as a server or a watcher may never end, so only subagents hold a restart; it runs at the next status change, after the reply that reports the subagent. https://github.com/Brevilabs/obsidian-copilot-private/issues/175
function hasRunningSubagent(session: AgentSession): boolean {
  return session.getTasks().some((task) => task.kind === "subagent" && task.status === "running");
}

export type PermissionPrompter = (req: PermissionPrompt) => Promise<PermissionDecision>;

export type AskUserQuestionPrompter = (req: AskUserQuestionPrompt) => Promise<AgentQuestionAnswers>;

export type DescriptorResolver = (id: BackendId) => BackendDescriptor | undefined;

export interface PinnedChat {
  id: string;
  pinnedAt?: number;
}

export interface ArchivedChat {
  id: string;
  archivedAt?: number;
}

export interface ReplaceSessionOptions {
  seedSelection?: ModelSelection;
  agentSlug?: string | null;
  projectId?: ProjectScopeId;
}

export interface UnlistedSessionInput {
  backendId?: BackendId;
  projectId: ProjectScopeId;
  seedSelection?: ModelSelection;
  mode: CopilotMode | null;
  agent: SessionAgent;
  observeSessionEvent: (event: SessionEvent) => void;
  resumeSessionId?: SessionId;
  askedFrom?: BackendId;
}

export interface AgentSessionManagerOptions {
  permissionPrompter: PermissionPrompter;
  askUserQuestionPrompter?: AskUserQuestionPrompter;
  resolveDescriptor: DescriptorResolver;
  modelPreloader: AgentModelPreloader;
  beforeBackendStart?: (id: BackendId) => Promise<void>;
  backendStartServices: BackendStartServices;
  chatHistoryLastAccessedAt: RecentUsageManager<string>;
  persistenceManager?: AgentChatPersistenceManager;
  sessionIndex?: AgentSessionIndex;
  copilotMcpServer?: CopilotMcpServer;
  chatExtensions?: readonly ChatExtension<unknown>[];
  teammateAccess: TeammateAccess;
  resolveAgent?: (slug: string) => Promise<SessionAgent | null>;
  onChatReopened?: (chat: AgentSession) => void;
}

export class AgentSessionManager {
  private backends = new Map<BackendId, BackendProcess>();
  private starting = new Map<BackendId, Promise<BackendProcess>>();
  private sessions = new Map<string, AgentSession>();
  private chatUIStates = new Map<string, AgentChatUIState>();
  private activeSessionId: string | null = null;
  private activeProjectId: ProjectScopeId = GLOBAL_SCOPE;
  private scopeSeq = 0;
  private readonly lastActiveByScope = new Map<ProjectScopeId, string>();
  private readonly detachedSessionIds = new Set<string>();
  private readonly whenToolsLoaded = (): Promise<void> =>
    this.opts.copilotMcpServer?.whenToolsLoaded() ?? Promise.resolve();
  private historyRevision = 0;
  // Loads run one at a time; a request made while one runs shares the single load queued behind it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/808
  private historyLoadTail: Promise<unknown> = Promise.resolve();
  private readonly queuedHistoryLoads = new Map<ProjectScopeId, Promise<ChatHistoryItem[]>>();
  private readonly contentTracker: ProjectContentTracker;
  private readonly lastSeenProjectContentEpochBySession = new Map<string, number>();
  private previousProjectRecords: ProjectFileRecord[] = [];
  private projectRecordsUnsubscriber?: () => void;
  private readonly firstSessionPromiseByScope = new Map<ProjectScopeId, Promise<AgentSession>>();
  private readonly replacementCursorByChatInputId = new Map<string, Promise<string>>();
  readonly drafts: AgentInputDraftStore;
  private readonly resumedSessionPromiseById = new Map<string, Promise<AgentSession | null>>();
  private latestHistoryLoadRequestId = 0;
  private pendingCreates = 0;
  private listeners = new Set<() => void>();
  private disposed = false;
  private startingBackendId: BackendId | null = null;
  private lastError: string | null = null;
  private lastErrorSeq = 0;

  private readonly pendingBackendRestarts = new Map<
    BackendId,
    { reason: string; immediate: boolean }
  >();
  private readonly restartingBackends = new Set<BackendId>();
  /**
   * Backends running with spawn config the user has since changed. Applying it restarts the
   * backend and closes every session, so it waits for the user's Reload.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/475
   */
  private readonly heldConfigChanges = new Map<BackendId, string>();
  /**
   * Chat inputs mid-replacement during a backend restart, so the composer draft is not
   * pruned in the gap between the old session closing and its replacement existing.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/473
   */
  private readonly retainedChatInputIds = new Set<string>();
  // Keyed by chat input so a chat worked in stays live after a backend restart or an in-place replacement rebuilds its session.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
  private readonly promptedChatInputIds = new Set<string>();
  private readonly closingSessions = new Map<string, Promise<void>>();
  private readonly idleSessions = new Map<string, { since: number; timer: number }>();
  private readonly pendingQuotes = new Map<ProjectScopeId, readonly QuoteContext[]>();
  private readonly unlistedSessions = new Map<
    string,
    { session: AgentSession; backend: BackendProcess; askedFrom?: BackendId } | null
  >();
  private lastShownSessionId: string | null = null;
  /**
   * `backendId:baseModelId` pairs already warned about; the read runs on every session create.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/474
   */
  private readonly warnedUnavailableModels = new Set<string>();
  private readonly preloader: AgentModelPreloader;
  private readonly preloadStatus = new Map<BackendId, "pending" | "ready" | "error">();
  private readonly sessionState = new Map<
    string,
    {
      source?: { path: string };
      timer?: number;
      saving?: Promise<unknown>;
      // The sidecar write chain and a pending retry after a failed sidecar operation. The write
      // chain is awaited by close and delete so a landing write can never outlive its note.
      // The retry carries the capture sequence it belongs to: a retry older than the newest
      // capture is stale by definition and must not fire over the newer sidecar.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      sidecarSaving?: Promise<unknown>;
      sidecarSeq?: number;
      sidecarRetry?:
        | { delete: true; seq: number }
        | { replace: true; json: string; seq: number }
        | { json: string; seq: number };
      // True when the sidecar's prior state could not be vouched for: the open's read failed
      // with an I/O error, or the file exists but this version refused its snapshot. An empty
      // task store then says nothing about the file, so the delete branch preserves it, and a
      // new capture replaces it through the trash, keeping the old file recoverable. A landed
      // sidecar write or replace clears the flag, because the file is then this version's own
      // authoritative data.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      sidecarUnreliable?: boolean;
      indexTimer?: number;
      unsub?: () => void;
      signature?: string;
      savedLabel?: string | null;
      attentionUnsub?: () => void;
      withholdsSessionId?: boolean;
      replacedSessionId?: string;
      carriedMessages?: number;
      repliedThisRun?: boolean;
      lastReplyAtMs?: number;
    }
  >();

  private readonly defaultApplyChains = new Map<string, Promise<void>>();
  private readonly listedFileChanges = new WeakSet<readonly TurnFileChange[]>();
  private readonly settingsUnsub: () => void;

  private getSessionState(internalId: string) {
    let entry = this.sessionState.get(internalId);
    if (!entry) {
      entry = {};
      this.sessionState.set(internalId, entry);
    }
    return entry;
  }

  constructor(
    private readonly app: App,
    private readonly opts: AgentSessionManagerOptions
  ) {
    if (Platform.isMobile) {
      throw new Error("AgentSessionManager is desktop only");
    }
    this.preloader = opts.modelPreloader;
    this.drafts = new AgentInputDraftStore(app, (chatInputId) =>
      this.getLiveChatInputIds().includes(chatInputId)
    );
    this.settingsUnsub = subscribeToSettingsChange((prev, next) =>
      this.onDefaultSelectionsChanged(prev, next)
    );
    this.contentTracker = new ProjectContentTracker(this.app);
    this.setupProjectRecordChangeMonitor();
  }

  private onDefaultSelectionsChanged(prev: CopilotSettings, next: CopilotSettings): void {
    const prevBackends = prev.agentMode?.backends as
      | Record<string, { defaultModel?: ModelSelection | null } | undefined>
      | undefined;
    const nextBackends = next.agentMode?.backends as
      | Record<string, { defaultModel?: ModelSelection | null } | undefined>
      | undefined;
    for (const session of this.sessions.values()) {
      if (session.getStatus() === "closed") continue;
      const backendId = session.backendId;
      const before = prevBackends?.[backendId]?.defaultModel ?? null;
      const after = nextBackends?.[backendId]?.defaultModel ?? null;
      if (before?.baseModelId === after?.baseModelId && before?.effort === after?.effort) continue;
      const descriptor = this.opts.resolveDescriptor(backendId);
      if (!descriptor) continue;
      this.enqueueDefaultApply(session, descriptor);
    }
  }

  private enqueueDefaultApply(session: AgentSession, descriptor: BackendDescriptor): void {
    const backendId = session.backendId;
    const prior = this.defaultApplyChains.get(session.internalId) ?? Promise.resolve();
    const next = prior
      .then(() => session.ready)
      .then(() => {
        if (session.getStatus() === "closed") return;
        const target = this.getSeedSelection(backendId);
        if (!target) return;
        return descriptor
          .applySelection(session, target)
          .then(() => this.repairDefaultEffort(backendId, session.getState()));
      })
      .catch((e) => logWarn(`[AgentMode] re-applying default model for ${backendId} failed`, e))
      .finally(() => {
        if (this.defaultApplyChains.get(session.internalId) === next) {
          this.defaultApplyChains.delete(session.internalId);
        }
      });
    this.defaultApplyChains.set(session.internalId, next);
  }

  private setupProjectRecordChangeMonitor(): void {
    this.previousProjectRecords = getCachedProjectRecords();
    this.projectRecordsUnsubscriber?.();
    this.projectRecordsUnsubscriber = subscribeToProjectRecords((nextRecords) => {
      this.handleProjectRecordsChanged(nextRecords);
    });
  }

  private handleProjectRecordsChanged(nextRecords: ProjectFileRecord[]): void {
    if (this.disposed) return;
    const prevRecords = this.previousProjectRecords;
    this.previousProjectRecords = nextRecords;
    // The new home lists only chats whose project exists, so a project added or deleted reloads its lists:
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1145
    const prevIds = new Set(prevRecords.map((record) => record.project.id));
    if (
      nextRecords.length !== prevRecords.length ||
      nextRecords.some((record) => !prevIds.has(record.project.id))
    ) {
      this.markHistoryChanged();
    }

    for (const nextRecord of nextRecords) {
      const prevRecord = prevRecords.find((r) => r.project.id === nextRecord.project.id);
      if (!prevRecord) continue;
      const nextSignature = getProjectContextSignature(nextRecord);
      if (getProjectContextSignature(prevRecord) === nextSignature) continue;

      this.contentTracker.bumpEpoch(nextRecord.project.id);
    }
  }

  private buildFirstProjectContextBlock(internalId: string, projectId: ProjectScopeId): string {
    this.contentTracker.flushNow();
    this.lastSeenProjectContentEpochBySession.set(
      internalId,
      this.contentTracker.getEpoch(projectId)
    );
    return buildProjectContext(this.app, projectId);
  }

  private getProjectContextUpdates(
    internalId: string,
    projectId: ProjectScopeId
  ): { epoch: number; block: string } | null {
    if (projectId === GLOBAL_SCOPE) return null;
    this.contentTracker.flushNow();
    const epoch = this.contentTracker.getEpoch(projectId);
    const lastSeen = this.lastSeenProjectContentEpochBySession.get(internalId) ?? 0;
    if (epoch <= lastSeen) return null;
    return { epoch, block: buildProjectContextUpdatesBlock() };
  }

  private markProjectContextUpdatesDelivered(internalId: string, epoch: number): void {
    const lastSeen = this.lastSeenProjectContentEpochBySession.get(internalId) ?? 0;
    if (epoch > lastSeen) this.lastSeenProjectContentEpochBySession.set(internalId, epoch);
  }

  getChatHistoryItems(scope?: ProjectScopeId): Promise<ChatHistoryItem[]> {
    const key = scope ?? GLOBAL_SCOPE;
    const queued = this.queuedHistoryLoads.get(key);
    if (queued) return queued;
    const load = this.historyLoadTail.then(() => {
      this.queuedHistoryLoads.delete(key);
      return this.loadChatHistoryItems(scope);
    });
    this.queuedHistoryLoads.set(key, load);
    this.historyLoadTail = load.catch(() => undefined);
    return load;
  }

  private async loadChatHistoryItems(scope?: ProjectScopeId): Promise<ChatHistoryItem[]> {
    const persistence = this.opts.persistenceManager;
    const index = this.opts.sessionIndex;
    if (!persistence && !index) return EMPTY_HISTORY_ITEMS;

    const liveAttentionPaths = this.collectLiveAttentionPaths();

    let files: TFile[] = [];
    let markdownEntries: MarkdownChatEntry[] = [];
    if (persistence) {
      files = await persistence.getAgentChatHistoryFiles();
      markdownEntries = await Promise.all(
        files.map(async (file) => {
          const frontmatter = await this.readChatFrontmatter(file.path);
          const ref = sessionRefFromFrontmatter(frontmatter);
          const item = fileToHistoryItem(this.app, file, this.opts.chatHistoryLastAccessedAt);
          return {
            item: {
              ...item,
              sessionId: ref?.sessionId,
              pinnedAt: parseChatTimestamp(frontmatter?.pinnedAt),
              archivedAt: parseChatTimestamp(frontmatter?.archivedAt),
              // A chat answered before its note kept a reply time is listed by the note's last-active time; opening it
              // writes that time as its reply time first. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
              lastReplyAt:
                parseChatTimestamp(frontmatter?.lastReplyAt) ??
                parseChatTimestamp(frontmatter?.lastAccessedAt),
              ...(liveAttentionPaths.has(item.id) ? { needsAttention: true } : {}),
            },
            backendId: ref?.backendId,
            sessionId: ref?.sessionId,
          };
        })
      );
    }

    if (scope && scope !== GLOBAL_SCOPE && scope !== EVERY_CHAT_SCOPE) {
      const resolved = await Promise.all(
        files.map(async (file, i) => {
          const projectId =
            (await readChatPathProjectId(this.app, file.path))?.trim() || GLOBAL_SCOPE;
          return projectId === scope ? markdownEntries[i] : null;
        })
      );
      const scopedMarkdown = resolved.filter((entry): entry is MarkdownChatEntry => entry !== null);
      if (!index) {
        const items = scopedMarkdown.map((e) => e.item);
        return items.length === 0 ? EMPTY_HISTORY_ITEMS : items;
      }
      const scopedNative = (await index.getEntries()).filter((e) => e.projectId === scope);
      const merged = mergeChatHistoryItems(scopedMarkdown, scopedNative);
      return merged.length === 0 ? EMPTY_HISTORY_ITEMS : merged;
    }

    const merged = index
      ? mergeChatHistoryItems(markdownEntries, await index.getEntries())
      : markdownEntries.map((e) => e.item);
    // The new home lists archived projects' chats like any other: https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
    if (scope !== EVERY_CHAT_SCOPE) return this.hideArchivedProjectChats(merged);
    // A chat whose project was deleted cannot be opened, so the new home leaves it out of every list:
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1145
    return merged.filter((item) => !item.projectId || getCachedProjectRecordById(item.projectId));
  }

  // The global view drops every chat of an archived project; the project's own view still lists them.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/806
  private hideArchivedProjectChats(items: ChatHistoryItem[]): ChatHistoryItem[] {
    const archivedProjectIds = new Set(
      getCachedProjectRecords()
        .filter((record) => record.project.archivedAt !== undefined)
        .map((record) => record.project.id)
    );
    if (archivedProjectIds.size === 0) return items;
    return items.filter((item) => !item.projectId || !archivedProjectIds.has(item.projectId));
  }

  private collectLiveAttentionPaths(): Set<string> {
    const paths = new Set<string>();
    for (const [internalId, session] of this.sessions) {
      if (!session.getNeedsAttention()) continue;
      const path = this.sessionState.get(internalId)?.source?.path;
      if (path) paths.add(path);
    }
    return paths;
  }

  private recentChatIdsForSession(internalId: string, session: AgentSession): string[] {
    const ids: string[] = [];
    const path = this.sessionState.get(internalId)?.source?.path;
    if (path) ids.push(path);
    const backendSessionId = session.getBackendSessionId();
    if (backendSessionId) ids.push(buildNativeChatId(session.backendId, backendSessionId));
    return ids;
  }

  getOpenChatIds(): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const [internalId, session] of this.sessions) {
      // A starting or failed session has no backend resource for the user to close.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/429
      if (!session.getBackendSessionId()) continue;
      for (const id of this.recentChatIdsForSession(internalId, session)) ids.add(id);
    }
    return ids.size === 0 ? EMPTY_RECENT_CHAT_IDS : ids;
  }

  // A follow-up can stream longer than the index debounce, so visible Recent cards follow their open chat directly.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  watchChatPreview(id: string, publish: (preview: ChatReply) => void): () => void {
    for (const [internalId, session] of this.sessions) {
      if (
        !this.isOpenSession(session) ||
        !this.recentChatIdsForSession(internalId, session).includes(id)
      )
        continue;
      const update = () =>
        publish(summarizeLastMessage(session.store.getDisplayMessages(), this.resolvePreviewImage));
      update();
      return session.subscribe({ onMessagesChanged: update, onStatusChanged: () => {} });
    }
    const persistence = this.opts.persistenceManager;
    const file = !parseNativeChatId(id) && this.app.vault.getAbstractFileByPath(id);
    let active = true;
    if (persistence && file instanceof TFile) {
      void persistence
        .getLastMessage(file)
        .then((preview) => {
          if (active) publish(preview);
        })
        .catch((error) => logWarn("[AgentMode] Could not read chat preview", error));
    }
    return () => {
      active = false;
    };
  }

  getSessionChatIds(internalId: string): readonly string[] {
    const session = this.sessions.get(internalId);
    return session ? this.recentChatIdsForSession(internalId, session) : NO_CHAT_IDS;
  }

  // Archiving a chat on the new home shuts its agent down, so a request it waited on is gone; the chat on screen keeps
  // its agent while the user is in it. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
  async shutDownChats(ids: ReadonlySet<string>): Promise<void> {
    for (const [internalId, session] of Array.from(this.sessions)) {
      if (internalId === this.activeSessionId || !session.getBackendSessionId()) continue;
      if (this.recentChatIdsForSession(internalId, session).some((id) => ids.has(id))) {
        // An agent that cannot close one chat must not keep the other archived chats running.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
        await this.closeSession(internalId, { releaseBackend: true }).catch((error) =>
          logWarn(`[AgentMode] shutting down archived chat ${internalId} failed`, error)
        );
      }
    }
  }

  async closeChatSession(historyId: string): Promise<void> {
    for (const [internalId, session] of this.sessions) {
      // History can still display the native identity after the first autosave.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/429
      if (this.recentChatIdsForSession(internalId, session).includes(historyId)) {
        await this.closeSession(internalId, { releaseBackend: true });
        return;
      }
    }
  }

  private detachSession(id: string): void {
    const session = this.sessions.get(id);
    if (!session || this.detachedSessionIds.has(id)) return;
    const scopeIdsBefore = this.getSessionIdsForScope(session.projectId);
    const closedIndex = scopeIdsBefore.indexOf(id);
    this.detachedSessionIds.add(id);

    if (this.lastActiveByScope.get(session.projectId) === id) {
      this.lastActiveByScope.delete(session.projectId);
    }
    if (this.activeSessionId === id) {
      const nextId = pickScopeNeighbor(
        this.getSessionIdsForScope(session.projectId),
        closedIndex,
        this.lastActiveByScope.get(session.projectId)
      );
      this.activeSessionId = nextId;
      if (nextId) this.lastActiveByScope.set(session.projectId, nextId);
      this.markNeighborOpened(nextId);
    }
    this.closeSessionIfLeft(id);
    this.notify();
  }

  // Leaving a chat closes its session unless the user sent a message in it or left unsent input that closing would discard.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
  private keepsSessionWhenLeft(session: AgentSession): boolean {
    return (
      this.promptedChatInputIds.has(session.chatInputId) ||
      this.retainedChatInputIds.has(session.chatInputId) ||
      hasUnsentInput(this.drafts.get(session.chatInputId))
    );
  }

  private closeSessionIfLeft(id: string): void {
    const session = this.sessions.get(id);
    if (!session || id === this.activeSessionId || this.keepsSessionWhenLeft(session)) return;
    // A starting chat has no agent session to release yet, so it closes once it has started.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
    if (session.getStatus() === "starting") {
      const retry = () => this.closeSessionIfLeft(id);
      void session.ready.then(retry, retry);
      return;
    }
    void this.closeSession(id).catch((e) =>
      logWarn(`[AgentMode] closing a chat left without a message failed`, e)
    );
  }

  // Loaded sessions otherwise pile up until the user shuts each one down, so an idle one shuts down after a while, the least recently used first past the cap; reopening resumes it from history.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1121
  private isIdleLoadedSession(session: AgentSession): boolean {
    const id = session.internalId;
    if (!session.getBackendSessionId() || this.closingSessions.has(id)) return false;
    if (id === this.activeSessionId) return false;
    return (
      isIdle(session) &&
      !this.retainedChatInputIds.has(session.chatInputId) &&
      !hasUnsentInput(this.drafts.get(session.chatInputId))
    );
  }

  private trackIdleSessions(): void {
    if (this.disposed) return;
    for (const [id, { timer }] of this.idleSessions) {
      const session = this.sessions.get(id);
      if (session && this.isIdleLoadedSession(session)) continue;
      window.clearTimeout(timer);
      this.idleSessions.delete(id);
    }
    for (const session of this.sessions.values()) {
      const id = session.internalId;
      if (this.idleSessions.has(id) || !this.isIdleLoadedSession(session)) continue;
      const timer = window.setTimeout(() => this.shutDownIdleSession(id), IDLE_SESSION_SHUTDOWN_MS);
      this.idleSessions.set(id, { since: Date.now(), timer });
    }
    let loaded = 0;
    for (const session of this.sessions.values()) {
      if (session.getBackendSessionId() && !this.closingSessions.has(session.internalId)) loaded++;
    }
    const leastRecentlyUsed = Array.from(this.idleSessions)
      .sort(([, a], [, b]) => a.since - b.since)
      .slice(0, Math.max(0, loaded - MAX_LOADED_SESSIONS));
    for (const [id] of leastRecentlyUsed) this.shutDownIdleSession(id);
  }

  private shutDownIdleSession(id: string): void {
    const session = this.sessions.get(id);
    if (!session || !this.isIdleLoadedSession(session)) return;
    void this.closeSession(id).catch((e) =>
      logWarn(`[AgentMode] shutting down an idle chat failed`, e)
    );
  }

  getRunningChatIds(): ReadonlySet<string> {
    return this.chatIdsWhere(isResponding);
  }

  getWaitingChatIds(): ReadonlySet<string> {
    return this.chatIdsWhere(isWaitingOnUser);
  }

  getAttentionChatIds(): ReadonlySet<string> {
    return this.chatIdsWhere((session) => session.getNeedsAttention());
  }

  async markRead(chatId: string): Promise<void> {
    // Mark as read cannot dismiss a chat whose agent waits on the user; only an answer can.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1063
    if (this.getWaitingChatIds().has(chatId)) return;
    for (const [internalId, session] of this.sessions) {
      if (this.recentChatIdsForSession(internalId, session).includes(chatId)) {
        session.clearNeedsAttention();
      }
    }
    const ref = parseNativeChatId(chatId) ?? (await this.readSessionRefFromFile(chatId));
    if (ref) await this.opts.sessionIndex?.markRead(ref.backendId, ref.sessionId);
    this.markHistoryChanged();
  }

  getHistoryRevision(): number {
    return this.historyRevision;
  }

  private markHistoryChanged(): void {
    this.historyRevision++;
    this.notify();
  }

  private chatIdsWhere(include: (session: AgentSession) => boolean): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const [internalId, session] of this.sessions) {
      if (!include(session)) continue;
      for (const id of this.recentChatIdsForSession(internalId, session)) ids.add(id);
    }
    return ids.size === 0 ? EMPTY_RECENT_CHAT_IDS : ids;
  }

  async updateChatTitle(fileId: string, newTitle: string): Promise<void> {
    const native = parseNativeChatId(fileId);
    if (native) {
      const index = this.opts.sessionIndex;
      if (!index) throw new Error("Agent session index is not configured.");
      await index.setTitle(native.backendId, native.sessionId, newTitle);
      this.findLiveSession(native.backendId, native.sessionId)?.setLabel(newTitle);
      this.markHistoryChanged();
      return;
    }
    const persistence = this.opts.persistenceManager;
    if (!persistence) throw new Error("Agent chat persistence is not configured.");
    await persistence.updateTopic(fileId, newTitle);
    for (const [internalId, session] of this.sessions) {
      if (this.getSessionSourcePath(internalId) === fileId) session.setLabel(newTitle);
    }
  }

  async setChatPinned(id: string, pinned: boolean, pinnedAt = Date.now()): Promise<PinnedChat> {
    const persistence = this.opts.persistenceManager;
    if (!persistence) throw new Error("Agent chat persistence is not configured.");
    // The pin lives in the chat's note, so a chat that has none is saved as one first.
    // https://github.com/logancyang/obsidian-copilot/issues/3195
    const path = await this.ensureChatNote(id);
    await persistence.setPinnedAt(path, pinned ? pinnedAt : null);
    return { id: path, pinnedAt: pinned ? pinnedAt : undefined };
  }

  async setChatArchived(id: string, archived: boolean): Promise<ArchivedChat> {
    const persistence = this.opts.persistenceManager;
    if (!persistence) throw new Error("Agent chat persistence is not configured.");
    // The archive flag lives in the chat's note, so a chat that has none is saved as one first.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/805
    const path = await this.ensureChatNote(id);
    const archivedAt = archived ? Date.now() : null;
    await persistence.setArchivedAt(path, archivedAt);
    this.markHistoryChanged();
    return { id: path, archivedAt: archivedAt ?? undefined };
  }

  async ensureChatNote(id: string): Promise<string> {
    const native = parseNativeChatId(id);
    return native ? this.saveNativeChatAsNote(native.backendId, native.sessionId) : id;
  }

  private async saveNativeChatAsNote(backendId: BackendId, sessionId: string): Promise<string> {
    const live = this.findLiveSession(backendId, sessionId);
    if (live) return this.saveAsNote(live, sessionId);
    // Pinning or bookmarking a closed chat must not open it, so it is resumed off-screen and closed
    // once saved, unless the user opened it meanwhile. https://github.com/logancyang/obsidian-copilot/issues/3195
    const { entry, projectId } = await this.readNativeChatEntry(backendId, sessionId);
    const session = await this.resumeNativeChat(backendId, sessionId, entry, projectId);
    try {
      return await this.saveAsNote(session, sessionId);
    } finally {
      if (this.activeSessionId !== session.internalId) await this.closeSession(session.internalId);
    }
  }

  private async saveAsNote(session: AgentSession, sessionId: string): Promise<string> {
    const saved = await this.saveSessionNow(session);
    if (!saved) throw new Error(`Could not save chat ${sessionId} as a note.`);
    return saved.path;
  }

  async deleteChatHistory(fileId: string): Promise<void> {
    const index = this.opts.sessionIndex;
    const persistence = this.opts.persistenceManager;
    const native = parseNativeChatId(fileId);
    if (native && !index) throw new Error("Agent session index is not configured.");
    if (!native && !persistence) throw new Error("Agent chat persistence is not configured.");

    const ref = native ?? (await this.readSessionRefFromFile(fileId));

    const savedPaths = await this.closeOpenChatForDelete(fileId);

    // Keep the note recoverable when the history write fails. https://github.com/logancyang/obsidian-copilot/issues/2888
    if (ref && index) {
      this.cancelPendingIndexTouch(ref.backendId, ref.sessionId);
      await index.deleteSession(ref.backendId, ref.sessionId);
      await index.flushOrThrow();
    }
    const notePaths = new Set(native ? savedPaths : [fileId, ...savedPaths]);
    if (persistence) {
      for (const path of notePaths) {
        await persistence.deleteFile(path);
        // The sidecar beside a deleted note is trashed with it, so restoring the note from
        // the trash also restores its transcript. Every in-flight sidecar write settled
        // already: closeOpenChatForDelete awaited the per-chat sidecar tail.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await persistence.trashTaskSidecar(path);
      }
    }
    this.markHistoryChanged();
  }

  // An open chat must be gone before its files are, or autosave writes the note again. Delete never
  // saves: it stops new autosaves first, and only waits for a save that is already writing, so this
  // returns the notes the closed chats already have. State stays so that running save is awaited.
  // https://github.com/logancyang/obsidian-copilot/issues/2888
  private async closeOpenChatForDelete(historyId: string): Promise<string[]> {
    const savedPaths: string[] = [];
    for (const [internalId, session] of Array.from(this.sessions)) {
      if (!this.recentChatIdsForSession(internalId, session).includes(historyId)) continue;
      const state = this.sessionState.get(internalId);
      if (state) this.stopAutoSave(state);
      await this.closeSession(internalId);
      if (state?.source?.path) savedPaths.push(state.source.path);
    }
    return savedPaths;
  }

  private cancelPendingIndexTouch(backendId: BackendId, sessionId: string): void {
    for (const session of this.sessions.values()) {
      if (session.backendId !== backendId) continue;
      if (session.getBackendSessionId() !== sessionId) continue;
      const state = this.sessionState.get(session.internalId);
      if (state?.indexTimer) {
        window.clearTimeout(state.indexTimer);
        state.indexTimer = undefined;
      }
    }
  }

  private async readSessionRefFromFile(
    fileId: string
  ): Promise<{ backendId: BackendId; sessionId: string } | null> {
    return sessionRefFromFrontmatter(await this.readChatFrontmatter(fileId));
  }

  private async readChatFrontmatter(fileId: string): Promise<Record<string, unknown> | undefined> {
    const file = this.app.vault.getAbstractFileByPath(fileId);
    const cached =
      file instanceof TFile ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    if (cached) return cached;
    try {
      return (await readFrontmatterViaAdapter(this.app, fileId)) ?? undefined;
    } catch {
      return undefined;
    }
  }

  async getOrCreateActiveSession(): Promise<AgentSession> {
    if (this.disposed) {
      throw new Error("AgentSessionManager has been shut down");
    }
    const active = this.getActiveSession();
    if (active && active.projectId === this.activeProjectId && active.getStatus() !== "closed") {
      return active;
    }
    const scope = this.activeProjectId;
    const pending = this.firstSessionPromiseByScope.get(scope);
    if (pending) return pending;
    const promise = this.createSession(undefined, scope);
    this.firstSessionPromiseByScope.set(scope, promise);
    try {
      return await promise;
    } finally {
      this.firstSessionPromiseByScope.delete(scope);
    }
  }

  async createSession(
    backendId?: BackendId,
    projectId: ProjectScopeId = this.activeProjectId,
    seedSelection?: ModelSelection,
    chatInputId?: string,
    agentSlug?: string
  ): Promise<AgentSession> {
    if (this.disposed) {
      throw new Error("AgentSessionManager has been shut down");
    }

    const requestedId = backendId ?? getSettings().agentMode?.activeBackend ?? "opencode";
    const resolvedId = this.opts.resolveDescriptor(requestedId) ? requestedId : "opencode";
    const errorSeqAtStart = this.lastErrorSeq;
    const descriptor = this.resolveDescriptor(resolvedId);
    const resolvedSeed = seedSelection ?? this.getSeedSelection(resolvedId) ?? undefined;
    if (!resolvedSeed && descriptor.routesCopilotModels) {
      const message = `Enable a model for ${descriptor.displayName} in Copilot's model settings to start a chat.`;
      this.setLastError(message);
      this.notify();
      throw new Error(message);
    }

    const projectRecord =
      projectId === GLOBAL_SCOPE ? undefined : getCachedProjectRecordById(projectId);

    await this.ensureScopeInstructions(projectId, projectRecord);

    const cwd = this.resolveSessionCwd(projectId);
    const agent = await this.loadAgent(agentSlug);

    this.pendingCreates++;
    this.startingBackendId = resolvedId;
    this.notify();

    let backend: BackendProcess;
    try {
      backend = await this.ensureBackend(resolvedId, descriptor);
    } catch (err) {
      this.setLastError(err2String(err));
      this.finishPendingCreate();
      throw err;
    }

    const internalId = uuidv4();
    const mcpServers = await this.connectCopilotMcpServer(internalId, descriptor, agentSlug);

    if (this.disposed) {
      this.finishPendingCreate();
      throw new Error("AgentSessionManager was shut down during session creation");
    }

    const resolvedChatInputId = chatInputId ?? uuidv4();
    const session = AgentSession.start({
      backend,
      cwd,
      internalId,
      chatInputId: resolvedChatInputId,
      backendId: resolvedId,
      projectId,
      defaultModelSelection: resolvedSeed,
      defaultMode: this.getDefaultMode(resolvedId),
      getDescriptor: () => this.opts.resolveDescriptor(resolvedId),
      getDisplayName: (backendId) => this.resolveDescriptor(backendId).displayName,
      getApp: () => this.app,
      chatExtensions: this.opts.chatExtensions,
      mcpServers,
      whenToolsLoaded: this.whenToolsLoaded,
      agentSlug,
      agent,
      ...(projectId !== GLOBAL_SCOPE
        ? {
            getProjectContextBlock: () => this.buildFirstProjectContextBlock(internalId, projectId),
            getProjectContextUpdates: () => this.getProjectContextUpdates(internalId, projectId),
            markProjectContextUpdatesDelivered: (epoch: number) =>
              this.markProjectContextUpdatesDelivered(internalId, epoch),
          }
        : {}),
    });
    this.sessions.set(session.internalId, session);
    this.chatUIStates.set(
      session.internalId,
      new AgentChatUIState(session, agent ? this.opts.teammateAccess : undefined)
    );
    const pendingQuotes = this.pendingQuotes.get(projectId);
    if (pendingQuotes) {
      this.pendingQuotes.delete(projectId);
      this.appendQuotes(resolvedChatInputId, pendingQuotes);
    }
    this.detachedSessionIds.delete(session.internalId);
    this.lastActiveByScope.set(projectId, session.internalId);
    // A restart reselects the user's chat once every chat is rebuilt; a rebuilt chat taking the selection meanwhile would receive the user's next message.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/877
    if (projectId === this.activeProjectId && !this.restartingBackends.has(resolvedId)) {
      this.activeSessionId = session.internalId;
    }
    this.attachAutoSave(session);
    this.attachAttentionTracking(session);
    this.notify();
    refreshLatestVersion();

    void session.ready
      .then(async () => {
        if (descriptor.applyInitialSessionConfig) {
          try {
            await descriptor.applyInitialSessionConfig(session, getSettings(), resolvedSeed);
          } catch (e) {
            logWarn(
              `[AgentMode] applyInitialSessionConfig failed for ${resolvedId}; continuing`,
              e
            );
          }
        }
        this.repairDefaultEffort(resolvedId, session.getState());
        if (this.lastErrorSeq === errorSeqAtStart) {
          this.lastError = null;
        }
        logInfo(
          `[AgentMode] session ready (internal=${session.internalId} backend-id=${session.getBackendSessionId()} backend=${resolvedId}); pool size=${this.sessions.size}`
        );
        await replayPersistedMode(session, this.getDefaultMode(resolvedId));
      })
      .catch((err) => {
        this.setLastError(err2String(err));
      })
      .finally(() => this.finishPendingCreate());

    return session;
  }

  async createGlobalSessionWithDraft(initialDraft: string): Promise<AgentSession> {
    const projectId = GLOBAL_SCOPE;
    const previousActiveProjectId = this.activeProjectId;
    const scopeSeq = this.setActiveScope(projectId);
    let session: AgentSession;
    try {
      session = await this.createSession(undefined, projectId);
    } catch (error) {
      this.rollbackOptimisticScopeSwitch(previousActiveProjectId, scopeSeq);
      throw error;
    }
    this.drafts.update(session.chatInputId, (draft) => ({ ...draft, input: initialDraft }));
    return session;
  }

  // A custom agent asked from another chat works in a chat with no tab that no chat list, index or note shows.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/944
  async startUnlistedSession({
    backendId,
    projectId,
    seedSelection,
    mode,
    agent,
    observeSessionEvent,
    resumeSessionId,
    askedFrom,
  }: UnlistedSessionInput): Promise<AgentSession> {
    if (this.disposed) throw new Error("AgentSessionManager has been shut down");
    const resolvedId = backendId ?? getSettings().agentMode?.activeBackend ?? "opencode";
    const descriptor = this.resolveDescriptor(resolvedId);
    const seed = seedSelection ?? this.getSeedSelection(resolvedId) ?? undefined;
    const cwd = this.resolveSessionCwd(projectId);
    const backend = await this.ensureBackend(resolvedId, descriptor);
    const internalId = uuidv4();
    this.unlistedSessions.set(internalId, null);
    const mcpServers = await this.connectCopilotMcpServer(internalId, descriptor, agent.slug);
    const options = {
      backend,
      cwd,
      internalId,
      backendId: resolvedId,
      projectId,
      defaultModelSelection: seed,
      defaultMode: mode,
      getDescriptor: () => this.opts.resolveDescriptor(resolvedId),
      getDisplayName: (id: BackendId) => this.resolveDescriptor(id).displayName,
      getApp: () => this.app,
      agentSlug: agent.slug,
      agent,
      observeSessionEvent,
      whenToolsLoaded: this.whenToolsLoaded,
    };
    // Asking the same agent again, as after a restart, carries on its earlier conversation while its agent still keeps it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/945
    const session =
      (resumeSessionId &&
        (await this.reopenSession(
          new AgentSession({ ...options, backendSessionId: resumeSessionId }),
          backend,
          { sessionId: resumeSessionId, cwd, projectId, mcpServers, agent }
        ))) ||
      AgentSession.start({ ...options, mcpServers });
    this.unlistedSessions.set(internalId, { session, backend, askedFrom });
    const unsubscribe = session.subscribe({
      onMessagesChanged: () => {},
      onStatusChanged: (status) => {
        // The asking chat's backend restarts only after the turn that passes the asked agent's reply on, which that chat's own status change runs.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/945
        if (askedFrom !== resolvedId) void this.flushDeferredBackendRestartIfReady(resolvedId);
        if (status !== "closed") return;
        unsubscribe();
        this.unlistedSessions.delete(internalId);
        this.opts.copilotMcpServer?.disconnect(internalId);
        // A closed asked agent passes no reply on, so no turn of the asking chat releases the restart it held.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/945
        if (askedFrom) void this.flushDeferredBackendRestartIfReady(askedFrom);
      },
    });
    try {
      if (this.disposed)
        throw new Error("AgentSessionManager was shut down during session creation");
      await session.ready;
      await descriptor
        .applyInitialSessionConfig?.(session, getSettings(), seed)
        .catch((e) => logWarn(`[AgentMode] applyInitialSessionConfig failed for ${resolvedId}`, e));
      await replayPersistedMode(session, mode);
    } catch (error) {
      await session.dispose();
      throw error;
    }
    return session;
  }

  isUnlistedSession(sessionKey: string): boolean {
    return this.unlistedSessions.has(sessionKey);
  }

  async addContextNoteToActiveChat(note: TFile): Promise<void> {
    const session = await this.getOrCreateActiveSession();
    this.drafts.addContextNote(session.chatInputId, note);
  }

  async addQuotesToActiveChat(quotes: readonly QuoteContext[]): Promise<void> {
    const scope = this.activeProjectId;
    let session: AgentSession;
    try {
      session = await this.getOrCreateActiveSession();
    } catch (error) {
      // Before any agent is picked no chat can start, so the quotes wait for the chat the user starts next. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
      logWarn("[AgentMode] no chat to add quotes to; keeping them for the next chat", error);
      this.pendingQuotes.set(scope, [...(this.pendingQuotes.get(scope) ?? []), ...quotes]);
      return;
    }
    this.appendQuotes(session.chatInputId, quotes);
  }

  editQuote(id: string, edit: (quote: QuoteContext) => QuoteContext | null): void {
    const edited = (quotes: readonly QuoteContext[]) =>
      quotes.flatMap((quote) => (quote.id === id ? (edit(quote) ?? []) : [quote]));
    for (const [scope, quotes] of this.pendingQuotes) this.pendingQuotes.set(scope, edited(quotes));
    for (const { chatInputId } of this.sessions.values()) {
      this.drafts.update(chatInputId, (draft) =>
        draft.quotes.some((quote) => quote.id === id)
          ? { ...draft, quotes: edited(draft.quotes) }
          : draft
      );
    }
  }

  private appendQuotes(chatInputId: string, quotes: readonly QuoteContext[]): void {
    this.drafts.update(chatInputId, (draft) => ({
      ...draft,
      quotes: [...draft.quotes, ...quotes],
    }));
  }

  private setLastError(message: string): void {
    this.lastError = message;
    this.lastErrorSeq++;
  }

  private finishPendingCreate(): void {
    this.pendingCreates--;
    if (this.pendingCreates === 0) this.startingBackendId = null;
    this.notify();
  }

  private resolveDescriptor(backendId: BackendId): BackendDescriptor {
    const descriptor = this.opts.resolveDescriptor(backendId);
    if (!descriptor) {
      throw new Error(`Unknown backend "${backendId}". Did you forget to register it?`);
    }
    return descriptor;
  }

  // A chat whose agent cannot load (custom agents not available, or its folder removed outside Copilot) runs as a Copilot chat and keeps naming its agent.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/937
  private async loadAgent(slug: string | null | undefined): Promise<SessionAgent | null> {
    if (!slug || !this.opts.resolveAgent) return null;
    return this.opts.resolveAgent(slug);
  }

  private resolveSessionCwd(projectId: ProjectScopeId): string {
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) {
      throw new Error("Copilot Chat requires Obsidian on desktop.");
    }
    return resolveScopeCwd(adapter.getBasePath(), projectId);
  }

  getActiveProjectId(): ProjectScopeId {
    return this.activeProjectId;
  }

  getSessionsForScope(projectId: ProjectScopeId): AgentSession[] {
    const scoped: AgentSession[] = [];
    for (const session of this.sessions.values()) {
      if (session.projectId !== projectId) continue;
      if (this.detachedSessionIds.has(session.internalId)) continue;
      scoped.push(session);
    }
    return scoped.length === 0 ? EMPTY_SESSIONS : scoped;
  }

  private getSessionIdsForScope(projectId: ProjectScopeId): string[] {
    return this.getSessionsForScope(projectId).map((session) => session.internalId);
  }

  async startNewProjectChat(projectId: ProjectScopeId): Promise<void> {
    if (this.disposed) return;
    if (!getCachedProjectRecordById(projectId)) {
      new Notice("This project no longer exists. Restore it to open its chats.");
      return;
    }
    const previousProjectId = this.activeProjectId;
    const previousSessionId = this.activeSessionId;
    const scopeSeq = this.setActiveScope(projectId);
    this.activeSessionId = null;
    this.notify();
    try {
      await this.getOrCreateActiveSession();
    } catch (error) {
      this.rollbackOptimisticScopeSwitch(previousProjectId, scopeSeq, previousSessionId);
      throw error;
    }
    this.touchProjectUsage(projectId);
  }

  private async ensureScopeInstructions(
    projectId: ProjectScopeId,
    record: ProjectFileRecord | undefined
  ): Promise<void> {
    if (projectId === GLOBAL_SCOPE) {
      await ensureAgentsFileForDiscovery(this.app, "");
      return;
    }
    if (!record) return;
    await ensureAgentsFileForDiscovery(this.app, "");
    await moveProjectPromptToAgentsFile(this.app, record);
    await ensureAgentsFileForDiscovery(
      this.app,
      getProjectAnchorFromConfigPath(record.filePath).projectFolderPath
    );
  }

  private touchProjectUsage(projectId: ProjectScopeId): void {
    if (this.disposed || projectId === GLOBAL_SCOPE || this.activeProjectId !== projectId) return;
    void ProjectFileManager.getInstance(this.app).touchProjectLastUsed(projectId);
  }

  private parkActiveScope(): void {
    const active = this.getActiveSession();
    if (active && active.getStatus() !== "closed") {
      this.lastActiveByScope.set(active.projectId, active.internalId);
    }
  }

  private setActiveScope(projectId: ProjectScopeId): number {
    if (projectId === this.activeProjectId) return this.scopeSeq;
    this.parkActiveScope();
    this.activeProjectId = projectId;
    return ++this.scopeSeq;
  }

  private rollbackOptimisticScopeSwitch(
    previousProjectId: ProjectScopeId,
    attemptedScopeVersion: number,
    previousSessionId = this.activeSessionId
  ): void {
    if (this.scopeSeq === attemptedScopeVersion) {
      this.activeProjectId = previousProjectId;
      this.activeSessionId = previousSessionId;
      this.scopeSeq++;
      this.notify();
    }
  }

  setDefaultBackend(backendId: BackendId): void {
    if (getSettings().agentMode?.activeBackend === backendId) return;
    setSettings((cur) => ({
      agentMode: { ...cur.agentMode, activeBackend: backendId },
    }));
    this.notify();
  }

  getDefaultSelection(backendId: BackendId): ModelSelection | null {
    const backends = getSettings().agentMode?.backends as
      | Record<string, { defaultModel?: ModelSelection | null } | undefined>
      | undefined;
    return backends?.[backendId]?.defaultModel ?? null;
  }

  /**
   * A carried selection wins, then the saved default, then the first enabled model with
   * credentials; the saved preference itself is never rewritten.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/474
   * https://github.com/logancyang/obsidian-copilot/issues/3319
   */
  getSeedSelection(backendId: BackendId, preferred?: ModelSelection | null): ModelSelection | null {
    const saved = this.getDefaultSelection(backendId);
    const descriptor = this.opts.resolveDescriptor(backendId);
    const offered = descriptor?.getEnabledModelEntries?.(getSettings());
    const requested = preferred ?? saved;
    // A missing accessor cannot validate agent-native models. An empty list is
    // authoritative because it can mean the user just disabled the last model.
    // https://github.com/logancyang/obsidian-copilot/issues/3319
    if (!offered) return requested;

    const runnable = offered.filter((entry) => entry.credentialState === "ok");
    // A backend that may only run enabled models has no agent default to fall back to.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/625
    if (!requested && descriptor?.routesCopilotModels !== true) return null;

    const resolved =
      [preferred, saved].find(
        (selection): selection is ModelSelection =>
          !!selection && runnable.some((entry) => entry.baseModelId === selection.baseModelId)
      ) ?? (runnable[0] ? { baseModelId: runnable[0].baseModelId, effort: null } : null);
    if (requested && resolved?.baseModelId !== requested.baseModelId) {
      const replacementName = runnable.find(
        (entry) => entry.baseModelId === resolved?.baseModelId
      )?.name;
      this.warnSelectionNotRunnable(backendId, requested.baseModelId, replacementName);
    }
    return resolved;
  }

  private warnSelectionNotRunnable(
    backendId: BackendId,
    baseModelId: string,
    replacementName?: string
  ): void {
    const key = `${backendId}:${baseModelId}`;
    if (this.warnedUnavailableModels.has(key)) return;
    this.warnedUnavailableModels.add(key);
    const agent = this.resolveDescriptor(backendId).displayName;
    const model = baseModelId.split("/").pop() || baseModelId;
    logInfo(`[AgentMode] ${backendId} cannot start a chat on ${baseModelId}`);
    new Notice(
      replacementName
        ? `${agent} couldn't use ${model}. Using ${replacementName} instead.`
        : `${agent} couldn't use ${model}. Enable a model ${agent} can run.`
    );
  }

  private repairDefaultEffort(backendId: BackendId, state: BackendState | null): void {
    const saved = this.getDefaultSelection(backendId);
    const model = state?.model;
    if (!saved || model?.current.baseModelId !== saved.baseModelId) return;
    const options = model.availableModels.find(
      (entry) => entry.baseModelId === saved.baseModelId
    )?.effortOptions;
    const effort = resolveEffort(saved.effort, options);
    // Repair the durable preference as well as the session so future chats do
    // not repeatedly request a removed effort. Read the current saved value to
    // preserve valid settings edits made during startup.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/219
    if (effort !== saved.effort && effort === model.current.effort) {
      void this.persistDefaultSelection(backendId, { ...saved, effort }).catch((err) =>
        logWarn("Failed to save repaired agent effort", err)
      );
    }
  }

  async persistDefaultSelection(
    backendId: BackendId,
    selection: ModelSelection | null
  ): Promise<void> {
    setSettings((cur) => {
      const existing = (cur.agentMode.backends as Record<string, unknown> | undefined)?.[
        backendId
      ] as Record<string, unknown> | undefined;
      return {
        agentMode: {
          ...cur.agentMode,
          backends: {
            ...cur.agentMode.backends,
            [backendId]: { ...(existing ?? {}), defaultModel: selection },
          },
        },
      };
    });
  }

  async applySelection(
    patch: { baseModelId?: string; effort?: string | null },
    opts?: { expectBackendId?: BackendId }
  ): Promise<void> {
    const session = this.getActiveSession();
    if (!session) return;
    if (opts?.expectBackendId && session.backendId !== opts.expectBackendId) return;
    const current = session.getState()?.model?.current;
    if (!current) return;
    const descriptor = this.resolveDescriptor(session.backendId);
    const resolved: ModelSelection = {
      baseModelId: patch.baseModelId ?? current.baseModelId,
      effort: patch.effort !== undefined ? patch.effort : current.effort,
    };
    await descriptor.applySelection(session, resolved);
    this.repairDefaultEffort(session.backendId, session.getState());
  }

  async applyMode(backendId: BackendId, mode: CopilotMode, spec: ModeApplySpec): Promise<void> {
    const session = this.getActiveSession();
    if (!session || session.backendId !== backendId) return;
    const latestMapping = this.resolveDescriptor(backendId).getModeMapping?.(null, null);
    const latestNativeId =
      latestMapping?.kind === "setMode" ? latestMapping.canonical[mode] : undefined;
    const resolvedSpec: ModeApplySpec = latestNativeId
      ? { kind: "setMode", nativeId: latestNativeId }
      : spec;
    await applyModeSpec(session, resolvedSpec);
    await this.persistDefaultMode(backendId, mode);
  }

  getDefaultMode(backendId: BackendId): CopilotMode | null {
    const backends = getSettings().agentMode?.backends as
      | Record<string, { defaultMode?: CopilotMode | null } | undefined>
      | undefined;
    return backends?.[backendId]?.defaultMode ?? null;
  }

  async persistDefaultMode(backendId: BackendId, mode: CopilotMode | null): Promise<void> {
    setSettings((cur) => {
      const existing = (cur.agentMode.backends as Record<string, unknown> | undefined)?.[
        backendId
      ] as Record<string, unknown> | undefined;
      return {
        agentMode: {
          ...cur.agentMode,
          backends: {
            ...cur.agentMode.backends,
            [backendId]: { ...(existing ?? {}), defaultMode: mode },
          },
        },
      };
    });
  }

  getBackendProcess(backendId: BackendId): BackendProcess | null {
    return this.backends.get(backendId) ?? null;
  }

  async restartBackend(
    backendId: BackendId,
    reason: string,
    options?: { deferWhileBusy?: boolean }
  ): Promise<boolean> {
    if (this.disposed) return false;
    const inflight = this.starting.get(backendId);
    if (inflight) {
      await inflight.catch(() => undefined);
    }
    const backend = this.backends.get(backendId);
    if (!backend) return this.refreshWarmProbe(backendId, reason);
    // Most config changes preserve the current turn. A Search scope change may
    // opt out so no later tool call uses the prior privacy boundary.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/121
    if (options?.deferWhileBusy !== false && this.hasBusySession(backendId)) {
      const prev = this.pendingBackendRestarts.get(backendId);
      this.pendingBackendRestarts.set(backendId, {
        reason: prev ? `${prev.reason}; ${reason}` : reason,
        immediate: prev?.immediate ?? false,
      });
      logInfo(`[AgentMode] deferred ${backendId} backend restart: ${reason}`);
      // The chat's Reload action reports a queued restart as in progress, so
      // publish the queue entry rather than leaving the button looking inert.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
      this.notify();
      return true;
    }
    await this.restartBackendNow(backendId, reason, options?.deferWhileBusy === false);
    return true;
  }

  /**
   * A running process keeps its spawn config, so the change is held while a session exists to
   * lose and offered as a Reload. Callers that must apply now call `restartBackend` directly.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/475
   */
  async noteSpawnConfigChanged(backendId: BackendId, reason: string): Promise<void> {
    if (this.disposed) return;
    const inflight = this.starting.get(backendId);
    if (inflight) await inflight.catch(() => undefined);
    if (this.disposed) return;
    if (!this.hasSessionOn(backendId)) {
      await this.restartBackend(backendId, reason);
      return;
    }
    const prev = this.heldConfigChanges.get(backendId);
    this.heldConfigChanges.set(backendId, prev ? `${prev}; ${reason}` : reason);
    logInfo(`[AgentMode] holding ${backendId} backend restart: ${reason}`);
    if (prev === undefined) this.notify();
  }

  hasHeldConfigChange(backendId: BackendId): boolean {
    return this.heldConfigChanges.has(backendId);
  }

  /**
   * Lets the Reload action show progress while the restart is queued behind a turn.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/475
   */
  isBackendRestartPending(backendId: BackendId): boolean {
    return this.restartingBackends.has(backendId) || this.pendingBackendRestarts.has(backendId);
  }

  /**
   * The Reload action: performs the restart `noteSpawnConfigChanged` declined to do.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/475
   */
  async applyHeldConfigChange(backendId: BackendId): Promise<void> {
    const reason = this.heldConfigChanges.get(backendId);
    if (reason === undefined) return;
    await this.restartBackend(backendId, reason);
  }

  private hasSessionOn(backendId: BackendId): boolean {
    return Array.from(this.sessions.values()).some((s) => s.backendId === backendId);
  }

  async onInstallStateChanged(backendId: BackendId): Promise<void> {
    if (this.disposed) return;
    const installState = this.opts.resolveDescriptor(backendId)?.getInstallState(getSettings());
    if (installState?.kind === "checking") return;
    if (installState?.kind !== "ready") {
      await this.restartBackend(backendId, "binary no longer available");
      this.preloader.clearCached(backendId);
      if (!installState || installState.kind === "absent") {
        if (this.preloadStatus.delete(backendId)) this.notify();
      }
      return;
    }
    const refreshed = await this.restartBackend(backendId, "binary path changed");
    if (!refreshed) {
      this.registerPreload(backendId, this.preloader.preload(backendId));
    }
  }

  private refreshWarmProbe(backendId: BackendId, reason: string): boolean {
    if (this.disposed) return false;
    if (!this.isBackendInstalled(backendId)) return false;
    const probe = this.preloader.refresh(backendId);
    if (!probe) return false;
    logInfo(`[AgentMode] refreshing warm ${backendId} probe: ${reason}`);
    this.registerPreload(backendId, probe);
    return true;
  }

  private isBackendInstalled(backendId: BackendId): boolean {
    const descriptor = this.opts.resolveDescriptor(backendId);
    return descriptor?.getInstallState(getSettings())?.kind === "ready";
  }

  getCachedModelCatalog(backendId: BackendId): BackendModelCatalog | null {
    return this.preloader.getCachedModelCatalog(backendId);
  }

  getEffortCatalog(backendId: BackendId): Record<string, EffortOption[]> | null {
    return this.preloader.getEffortCatalog(backendId);
  }

  subscribeModelCache(listener: () => void): () => void {
    return this.preloader.subscribe(listener);
  }

  getModelCacheSignature(backendId: BackendId): string {
    const status = this.getPreloadStatus(backendId);
    const catalog = modelCatalogSignature(this.getCachedModelCatalog(backendId));
    const effort = this.getEffortCatalog(backendId);
    const effortSig = effort
      ? Object.keys(effort)
          .sort()
          .map((id) => `${id}:${effort[id].map((o) => o.value ?? "").join(",")}`)
          .join("|")
      : "";
    return `${status}#${catalog}#${effortSig}`;
  }

  preloadModels(backendId: BackendId): Promise<void> {
    return this.preloader.preload(backendId);
  }

  registerPreload(backendId: BackendId, promise: Promise<void>): void {
    this.preloadStatus.set(backendId, "pending");
    this.notify();
    promise.then(
      () => {
        if (this.disposed) return;
        this.preloadStatus.set(backendId, "ready");
        this.notify();
      },
      () => {
        if (this.disposed) return;
        this.preloadStatus.set(backendId, "error");
        this.notify();
      }
    );
  }

  isPreloadReady(backendId?: BackendId): boolean {
    const id = backendId ?? getSettings().agentMode?.activeBackend;
    if (!id) return true;
    const status = this.preloadStatus.get(id);
    return status === undefined || status === "ready" || status === "error";
  }

  getPreloadStatus(backendId: BackendId): "pending" | "ready" | "error" | "absent" {
    return this.preloadStatus.get(backendId) ?? "absent";
  }

  // Leaving a chat and the user's own close can both close one session; the second call joins the first.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
  closeSession(id: string, options?: { releaseBackend: boolean }): Promise<void> {
    const inFlight = this.closingSessions.get(id);
    if (inFlight) return inFlight;
    const closing = this.closeSessionOnce(id, options).finally(() => {
      this.closingSessions.delete(id);
    });
    this.closingSessions.set(id, closing);
    return closing;
  }

  private async closeSessionOnce(id: string, options?: { releaseBackend: boolean }): Promise<void> {
    const session = this.sessions.get(id);
    if (!session) return;
    const closedScope = session.projectId;
    const scopeIdsBefore = this.getSessionIdsForScope(closedScope);
    const closedIdx = scopeIdsBefore.indexOf(id);
    // User-requested release must block new sends before cancellation and saving.
    // Internal teardown also works when the whole backend is being restarted.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/429
    if (options?.releaseBackend) {
      await session.releaseBackendSession();
    } else {
      try {
        await session.cancel();
      } catch (e) {
        logWarn(`[AgentMode] cancel during closeSession failed`, e);
      }
      // Codex keeps a dropped chat's session and its MCP connection, so reopening it from history would call send_feedback with the revoked token.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/672
      if (session.getBackendSessionId() && !this.restartingBackends.has(session.backendId)) {
        try {
          await session.releaseBackendSession();
        } catch (e) {
          logWarn(`[AgentMode] releasing the backend session during closeSession failed`, e);
        }
      }
    }
    await this.drainAutoSave(session);
    try {
      await session.dispose();
    } catch (e) {
      logWarn(`[AgentMode] dispose during closeSession failed`, e);
    }
    this.detachAutoSave(id);
    this.opts.copilotMcpServer?.disconnect(id);
    this.sessions.delete(id);
    if (!this.getLiveChatInputIds().includes(session.chatInputId)) {
      this.promptedChatInputIds.delete(session.chatInputId);
    }
    this.chatUIStates.delete(id);
    this.lastSeenProjectContentEpochBySession.delete(id);
    this.detachedSessionIds.delete(id);
    if (this.lastActiveByScope.get(closedScope) === id) {
      this.lastActiveByScope.delete(closedScope);
    }
    if (this.activeSessionId === id) {
      const scopeIdsAfter = this.getSessionIdsForScope(closedScope);
      const nextId = pickScopeNeighbor(
        scopeIdsAfter,
        closedIdx,
        this.lastActiveByScope.get(closedScope)
      );
      this.activeSessionId = nextId;
      if (nextId) this.lastActiveByScope.set(closedScope, nextId);
      this.markNeighborOpened(nextId);
    }
    this.notify();
    // Closing an idle chat ends its subagents without a status change, so a restart they held runs now. https://github.com/Brevilabs/obsidian-copilot-private/issues/175
    void this.flushDeferredBackendRestartIfReady(session.backendId);
  }

  setActiveSession(id: string): void {
    const session = this.sessions.get(id);
    if (!session || !this.isOpenSession(session)) return;
    if (this.activeSessionId === id) return;
    if (session.projectId !== this.activeProjectId) {
      this.setActiveScope(session.projectId);
    }
    this.detachedSessionIds.delete(id);
    this.activeSessionId = id;
    this.lastActiveByScope.set(session.projectId, id);
    this.markSessionOpened(session);
    this.notify();
  }

  // Closing a chat shows its neighbor, which the user then reads as surely as one they clicked.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1059
  private markNeighborOpened(nextId: string | null): void {
    const next = nextId ? this.sessions.get(nextId) : undefined;
    if (next) this.markSessionOpened(next);
  }

  private markSessionOpened(
    session: AgentSession,
    sessionId = session.getBackendSessionId()
  ): void {
    // A chat whose agent waits on the user stays unread until the request is answered, so a glance does not hide that the agent is stuck.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1063
    if (session.getStatus() === "awaiting_permission") return;
    session.clearNeedsAttention();
    const index = this.opts.sessionIndex;
    if (!sessionId || !index) return;
    void index.markRead(session.backendId, sessionId).then((wasUnread) => {
      if (wasUnread) this.markHistoryChanged();
    });
  }

  async replaceSessionInPlace(
    oldId: string,
    backendId?: BackendId,
    options: ReplaceSessionOptions = {}
  ): Promise<AgentSession> {
    const replacementKey = this.sessions.get(oldId)?.chatInputId ?? oldId;
    const cursor =
      this.replacementCursorByChatInputId.get(replacementKey) ?? Promise.resolve(oldId);
    const replacement = cursor.then((currentId) =>
      this.replaceSessionInPlaceOnce(currentId, backendId, options)
    );
    const nextCursor = replacement.then(
      (current) => current.internalId,
      () => cursor
    );
    this.replacementCursorByChatInputId.set(replacementKey, nextCursor);
    try {
      return await replacement;
    } finally {
      if (this.replacementCursorByChatInputId.get(replacementKey) === nextCursor) {
        this.replacementCursorByChatInputId.delete(replacementKey);
      }
    }
  }

  private async replaceSessionInPlaceOnce(
    oldId: string,
    backendId?: BackendId,
    options: ReplaceSessionOptions = {}
  ): Promise<AgentSession> {
    const oldIdx = Array.from(this.sessions.keys()).indexOf(oldId);
    const replaced = this.sessions.get(oldId);
    // A chat with messages its agent never received moves with its note: the note is opened again on the other agent, as a restart opens it, and then names that agent.
    // Its pending save is written first, or it would land after the note names the new agent and point it back.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    if (replaced?.hasUserVisibleMessages()) await this.drainAutoSave(replaced);
    const note = replaced?.hasUserVisibleMessages()
      ? this.app.vault.getAbstractFileByPath(this.getSessionSourcePath(oldId))
      : null;
    const persistence = this.opts.persistenceManager;
    const loaded = note instanceof TFile && persistence ? await persistence.loadFile(note) : null;
    // A new chat moved to the project picked on the home keeps the agent and model it has when the move runs, since a teammate picked a moment earlier may still be switching it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
    const moving = options.projectId === undefined ? undefined : replaced;
    const created = await this.createSession(
      moving?.backendId ?? backendId,
      options.projectId ?? replaced?.projectId ?? this.activeProjectId,
      moving?.getState()?.model?.current ?? options.seedSelection,
      replaced?.chatInputId,
      (options.agentSlug === undefined ? replaced?.agentSlug : options.agentSlug) ?? undefined
    );
    // A message sent before the other agent is up ties the chat to the agent that received it, so the switch is dropped.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    if (replaced && this.isTiedToAgent(oldId)) {
      await this.closeSession(created.internalId);
      this.setActiveSession(oldId);
      return replaced;
    }
    if (loaded && note instanceof TFile) {
      this.restoreFromNote(created, false, note, loaded);
      if (loaded.label) created.setLabel(loaded.label);
    }
    if (options.projectId !== undefined) this.setActiveSession(created.internalId);
    this.moveIntoSessionSlot(created.internalId, oldIdx);
    void this.closeSession(oldId).catch((e) =>
      logWarn(`[AgentMode] closeSession during replaceSessionInPlace failed`, e)
    );
    if (loaded) await this.recordUnsentChatAgent(created, options.seedSelection);
    return created;
  }

  // A chat whose agent has received nothing reopens on the agent and model its note names, so the note follows each switch and model or effort change until the first send.
  // The chat has moved by then, so a failed write is only logged; the first send saves the agent anyway.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
  private recordUnsentChatAgent(session: AgentSession, model?: ModelSelection): Promise<void> {
    const state = this.getSessionState(session.internalId);
    const path = state.source?.path;
    const persistence = this.opts.persistenceManager;
    if (!path || !persistence || this.isTiedToAgent(session.internalId)) return Promise.resolve();
    const write = (state.saving ?? Promise.resolve())
      .then(() => persistence.setAgent(path, session.backendId, model))
      .catch((e) => logWarn(`[AgentMode] pointing ${path} at ${session.backendId} failed`, e));
    state.saving = write;
    return write;
  }

  isTiedToAgent(internalId: string): boolean {
    if (!this.sessions.get(internalId)?.hasUserVisibleMessages()) return false;
    const state = this.sessionState.get(internalId);
    return !state?.withholdsSessionId || state.replacedSessionId !== undefined;
  }

  async startNewChatInPlace(oldId: string, backendId?: BackendId): Promise<AgentSession> {
    const sessions = this.getSessions();
    // A first draft has no saved row in All chats, so returning home is the only way back to it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1153
    let home = sessions.findLast(
      (session) =>
        session.internalId !== oldId &&
        this.isOpenSession(session) &&
        !session.hasUserVisibleMessages() &&
        hasUnsentInput(this.drafts.get(session.chatInputId))
    );
    if (home) {
      this.setActiveSession(home.internalId);
    } else {
      const oldIdx = sessions.findIndex((session) => session.internalId === oldId);
      home = await this.createSession(
        backendId,
        this.sessions.get(oldId)?.projectId ?? this.activeProjectId
      );
      this.moveIntoSessionSlot(home.internalId, oldIdx);
    }
    // A chat the user worked in keeps running after New chat, reachable from All chats.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/849
    this.detachSession(oldId);
    return home;
  }

  async continueChatFrom(sourceId: string, messageId: string): Promise<AgentSession> {
    const source = this.sessions.get(sourceId);
    const persistence = this.opts.persistenceManager;
    if (!source || !persistence) throw new Error(`No open chat ${sourceId} to continue from`);
    const savedSource = await this.saveSessionNow(source);
    const sourceNote = savedSource && this.app.vault.getAbstractFileByPath(savedSource.path);
    if (!(sourceNote instanceof TFile)) {
      throw new Error(`Could not save chat ${sourceId} before continuing it`);
    }
    // Every earlier chat's note holds messages after the point this chat continues from, and agents found them by searching the vault.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    const { continuedFrom = [] } = await persistence.loadFile(sourceNote);
    const messages = source.store.getDisplayMessages();
    const [first, ...rest] = messages.slice(0, messages.findIndex((m) => m.id === messageId) + 1);
    // A chat link finds its note by the first message's time, so a continued chat that kept the original's would share the original's link.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    const startedAt = first.timestamp && { ...first.timestamp, epoch: Date.now() };
    const saved = await persistence.saveSession(
      [{ ...first, timestamp: startedAt }, ...rest].map(withoutAgentChats),
      source.backendId,
      {
        label: source.getLabel(),
        projectId: source.projectId,
        model: source.getState()?.model?.current,
        continuedFrom: [...continuedFrom, sourceNote.path],
        agent: source.agentSlug,
      }
    );
    const note = saved && this.app.vault.getAbstractFileByPath(saved.path);
    if (!(note instanceof TFile))
      throw new Error(`Could not save the chat continued from ${sourceId}`);
    return this.loadSessionFromHistory(note);
  }

  private moveIntoSessionSlot(id: string, slot: number): void {
    if (slot < 0) return;
    this.moveSession(id, slot);
    this.notify();
  }

  private moveSession(key: string, targetIdx: number): void {
    const entries = Array.from(this.sessions.entries());
    const fromIdx = entries.findIndex(([k]) => k === key);
    if (fromIdx === -1 || fromIdx === targetIdx) return;
    const [entry] = entries.splice(fromIdx, 1);
    entries.splice(targetIdx, 0, entry);
    this.sessions = new Map(entries);
  }

  renameSession(id: string, label: string | null): void {
    const session = this.sessions.get(id);
    if (!session) return;
    session.setLabel(label);
    this.notify();
  }

  getIsStarting(): boolean {
    return this.startingBackendId !== null;
  }

  getStartingBackendId(): BackendId | null {
    return this.startingBackendId;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  getSession(id: string): AgentSession | null {
    return this.sessions.get(id) ?? null;
  }

  getSessionByBackendId(backendSessionId: string): AgentSession | null {
    for (const session of this.sessions.values()) {
      if (session.getBackendSessionId() === backendSessionId) return session;
    }
    return null;
  }

  // A chat left a moment ago may still be closing; reopening it must not revive the session that is going away.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
  private isOpenSession(session: AgentSession): boolean {
    return session.getStatus() !== "closed" && !this.closingSessions.has(session.internalId);
  }

  private findLiveSession(backendId: BackendId, sessionId: string): AgentSession | null {
    for (const session of this.sessions.values()) {
      if (session.backendId !== backendId) continue;
      if (session.getBackendSessionId() !== sessionId) continue;
      if (!this.isOpenSession(session)) continue;
      return session;
    }
    return null;
  }

  getActiveSession(): AgentSession | null {
    return this.activeSessionId ? (this.sessions.get(this.activeSessionId) ?? null) : null;
  }

  getActiveChatUIState(): AgentChatUIState | null {
    return this.activeSessionId ? (this.chatUIStates.get(this.activeSessionId) ?? null) : null;
  }

  getSessions(): AgentSession[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Prune composer drafts against this rather than `getSessions()`, which omits tabs
   * mid-replacement during a backend restart.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/473
   */
  getLiveChatInputIds(): readonly string[] {
    const ids = new Set(this.retainedChatInputIds);
    for (const session of this.sessions.values()) ids.add(session.chatInputId);
    return ids.size === 0 ? EMPTY_CHAT_INPUT_IDS : Array.from(ids);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    // A chat is left once another one is shown; no chat shown while the next one starts, or a rollback to the same chat, leaves nothing.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
    if (this.activeSessionId !== null) {
      const left = this.lastShownSessionId;
      this.lastShownSessionId = this.activeSessionId;
      if (left && left !== this.activeSessionId) this.closeSessionIfLeft(left);
    }
    this.trackIdleSessions();
    this.drafts.prune();
    for (const l of this.listeners) {
      try {
        l();
      } catch (e) {
        logError("[AgentMode] manager listener threw", e);
      }
    }
  }

  // Feedback cards are optional, so a server that cannot start leaves the chat running without them.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/672
  private async connectCopilotMcpServer(
    internalId: string,
    descriptor: BackendDescriptor,
    agentSlug: string | undefined
  ): Promise<ReadonlyArray<AgentMcpServer>> {
    const server = this.opts.copilotMcpServer;
    if (!server || descriptor.connectsCopilotMcpServerAtSpawn) return EMPTY_MCP_SERVERS;
    // An asked agent's chat calls its own tools too, though no list shows it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/945
    const findChat: FindCallingChat = () =>
      this.sessions.get(internalId) ?? this.unlistedSessions.get(internalId)?.session ?? null;
    try {
      return [await server.connect(internalId, descriptor.id, findChat, false, agentSlug)];
    } catch (err) {
      logWarn("[AgentMode] Copilot MCP server unavailable; continuing without it", err);
      return EMPTY_MCP_SERVERS;
    }
  }

  // An asked agent's chat calls its own tools too, though no list shows it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/945
  findCallingChat(backendId: BackendId, backendSessionId: string | null): AgentSession | null {
    if (!backendSessionId) return null;
    const unlisted = Array.from(this.unlistedSessions.values()).flatMap((entry) =>
      entry ? [entry.session] : []
    );
    return (
      [...this.sessions.values(), ...unlisted].find(
        (session) =>
          session.backendId === backendId && session.getBackendSessionId() === backendSessionId
      ) ?? null
    );
  }

  async shutdown(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.settingsUnsub();
    this.projectRecordsUnsubscriber?.();
    this.projectRecordsUnsubscriber = undefined;
    this.contentTracker.dispose();
    this.drafts.dispose();
    for (const { timer } of this.idleSessions.values()) window.clearTimeout(timer);
    this.idleSessions.clear();
    logInfo(
      `[AgentMode] shutdown (pool size=${this.sessions.size}, backends=${this.backends.size})`
    );

    const allSessions = Array.from(this.sessions.values());
    const unlisted = Array.from(this.unlistedSessions.values()).flatMap((entry) =>
      entry ? [entry.session] : []
    );
    // Cancel before draining: the drain loop flushes every armed debounce timer on its pass,
    // so a session still streaming would turn the 500ms autosave into a note write per chunk
    // and stall plugin unload until the reply ended. closeSessionOnce cancels before it
    // drains for the same reason.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    await Promise.allSettled(
      [...allSessions, ...unlisted].map(async (session) => {
        try {
          await session.cancel();
        } catch (e) {
          logError("[AgentMode] cancel during shutdown failed", e);
        }
      })
    );
    await Promise.allSettled(allSessions.map((s) => this.drainAutoSave(s)));
    for (const id of Array.from(this.sessionState.keys())) {
      this.detachAutoSave(id);
    }

    await Promise.allSettled(
      [...allSessions, ...unlisted].map(async (session) => {
        try {
          await session.dispose();
        } catch (e) {
          logError("[AgentMode] dispose during shutdown failed", e);
        }
      })
    );
    this.opts.copilotMcpServer?.dispose();
    this.sessions.clear();
    this.chatUIStates.clear();
    this.lastSeenProjectContentEpochBySession.clear();
    this.activeSessionId = null;
    this.activeProjectId = GLOBAL_SCOPE;
    this.scopeSeq++;
    this.lastActiveByScope.clear();
    this.detachedSessionIds.clear();
    this.firstSessionPromiseByScope.clear();

    const allBackends = Array.from(this.backends.values());
    await Promise.allSettled(
      allBackends.map(async (proc) => {
        try {
          await proc.shutdown();
        } catch (e) {
          logError("[AgentMode] backend shutdown failed", e);
        }
      })
    );
    this.backends.clear();
    this.starting.clear();
    this.startingBackendId = null;
    this.listeners.clear();
    this.preloadStatus.clear();
    this.preloader.shutdown();
    await this.opts.sessionIndex?.flush();
  }

  async loadSessionFromHistory(file: TFile): Promise<AgentSession> {
    if (!this.opts.persistenceManager) {
      throw new Error("Agent chat persistence is not configured.");
    }
    if (this.disposed) {
      throw new Error("AgentSessionManager has been shut down");
    }
    const requestId = ++this.latestHistoryLoadRequestId;

    for (const [internalId, state] of this.sessionState.entries()) {
      if (this.getSessionSourcePath(internalId) !== file.path) continue;
      // A chat left a moment ago still saves into its note while it closes, so reopening waits for that save.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
      await this.closingSessions.get(internalId)?.catch(() => undefined);
      const existing = this.sessions.get(internalId);
      if (existing && this.isOpenSession(existing)) {
        this.setActiveSession(internalId);
        return existing;
      }
      state.source = undefined;
    }

    const previousActiveId = this.activeSessionId;

    const loaded = await this.opts.persistenceManager.loadFile(file);
    const indexEntry = loaded.sessionId
      ? await this.opts.sessionIndex?.getEntry(loaded.backendId, loaded.sessionId)
      : null;
    const projectId = loaded.projectId;
    if (projectId !== GLOBAL_SCOPE && !getCachedProjectRecordById(projectId)) {
      new Notice("This chat belongs to a project that no longer exists.");
      throw new OrphanedProjectError(projectId);
    }
    // The chat's project becomes the active one only once the chat is shown, or Copilot Chat would start a new chat in that
    // project while this one loads and show it in this one's place. https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    const resumed = loaded.sessionId
      ? await this.tryResumeSessionFromHistory(
          loaded.backendId,
          loaded.sessionId,
          projectId,
          undefined,
          undefined,
          loaded.agent
        )
      : null;
    // A note with no agent session to resume keeps its own record of the model it ran.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    const noteModel = loaded.model && this.getSeedSelection(loaded.backendId, loaded.model);
    const session =
      resumed ??
      (await this.createSession(
        loaded.backendId,
        projectId,
        noteModel ?? undefined,
        undefined,
        loaded.agent
      ));

    this.restoreFromNote(session, resumed !== null, file, loaded);
    this.opts.onChatReopened?.(session);
    // A note keeps only its title, so the title is the agent's while the index still holds it as the agent's; a rename made while the chat was closed changes only the note.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1118
    if (loaded.label) {
      const agentTitled = indexEntry?.titleSource === "agent" && indexEntry.title === loaded.label;
      session.restoreLabel(loaded.label, agentTitled ? "agent" : "user");
    }
    if (loaded.sessionId) {
      void this.opts.sessionIndex?.touch(loaded.backendId, loaded.sessionId);
    }
    if (requestId === this.latestHistoryLoadRequestId) {
      this.setActiveSession(session.internalId);
      // A chat its agent can no longer resume opens in a new, already selected session, so its unread state stays under the old one.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1059
      if (!resumed) this.markSessionOpened(session, loaded.sessionId);
      this.absorbIntoEmptyChat(session, previousActiveId);
      this.notify();
    }
    return session;
  }

  private restoreFromNote(
    session: AgentSession,
    resumed: boolean,
    file: TFile,
    loaded: LoadedAgentChat
  ): void {
    // A reattached session replays the chat with its tool calls and thinking, which the note's text-only copy lacks; turns that never reach the agent (fanout, local refusals) live only in the note, so a replay with fewer user turns leaves the note as the source. https://github.com/Brevilabs/obsidian-copilot-private/issues/671
    const replayedUserTurns = session.store
      .getDisplayMessages()
      .filter((m) => m.sender === USER_SENDER).length;
    // Claude's transcript keeps /compact only as command bookkeeping, which its replay drops.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/635
    // A chat's leading messages that its agent got only as history are not in the agent's replay, so they are left out of the comparison and shown before it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    const carried = loaded.messages.slice(0, loaded.carriedMessages ?? 0);
    const ownMessages = loaded.messages.slice(carried.length);
    const savedUserTurns = ownMessages.filter(
      (m) => m.isVisible && m.sender === USER_SENDER && !isCompactCommand(m.message)
    ).length;
    const state = this.getSessionState(session.internalId);
    // History sent again to the agent names the earlier chats this one continues.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
    session.setContinuedFrom(loaded.continuedFrom);
    if (replayedUserTurns > 0 && replayedUserTurns >= savedUserTurns) {
      session.store.adoptNoteRows(ownMessages);
      if (carried.length > 0) {
        session.loadDisplayMessages([...carried, ...session.store.getDisplayMessages()]);
      }
    } else {
      session.loadDisplayMessages(loaded.messages);
      // The agent never saw this note's turns when its saved session is gone from this device.
      // https://github.com/logancyang/obsidian-copilot/issues/3643
      if (!resumed) {
        session.resendSavedHistoryOnNextTurn();
        state.carriedMessages = loaded.messages.length;
      }
    }
    session.seedSessionUsage(loaded.usage);
    session.restoreNoteChatStates(loaded.chatStates ?? NO_SAVED_CHAT_STATES);
    // Rebuild the task cards from the sidecar snapshot so a reopened chat shows the subagent work
    // it ran, not an empty task store. A still-running task settles to stopped on restore.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    if (loaded.taskState && !isEmptyTaskState(loaded.taskState)) {
      session.restoreTaskPersistence(loaded.taskState);
    }
    // A failed sidecar read or a refused snapshot leaves an empty store that proves nothing
    // about the file: mark the chat so the autosave delete branch preserves the (possibly
    // still valid) sidecar and a new capture replaces it through the trash. A landed sidecar
    // write clears the mark.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    if (loaded.taskReadFailed || loaded.taskSidecarRejected) state.sidecarUnreliable = true;
    state.source = file;
    state.savedLabel = loaded.label;
    // A fresh session has no transcript until its first prompt; saving it earlier repoints the note away from the session
    // another device can still resume, and each browse leaves a duplicate history row.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/814
    if (!resumed) {
      state.withholdsSessionId = true;
      state.replacedSessionId = loaded.sessionId;
    }
    // The restored title and usage schedule a save, which must find the note current rather than rewrite it for being opened.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/921
    state.signature = this.saveSignature(
      loaded.label ?? null,
      state.withholdsSessionId ? null : (loaded.sessionId ?? null),
      loaded.messages,
      loaded.usage ?? null,
      session.getNoteChatStates(),
      state.lastReplyAtMs,
      session.getTaskPersistence(),
      session.getTaskRevision()
    );
  }

  private absorbIntoEmptyChat(loaded: AgentSession, previousActiveId: string | null): void {
    if (!previousActiveId || previousActiveId === loaded.internalId) return;
    const previous = this.sessions.get(previousActiveId);
    // An empty chat holding unsent text is kept like any chat left with a draft, so opening a saved chat cannot discard it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
    if (!previous || previous.hasUserVisibleMessages() || this.keepsSessionWhenLeft(previous))
      return;
    const oldIdx = Array.from(this.sessions.keys()).indexOf(previousActiveId);
    if (oldIdx >= 0) {
      this.moveSession(loaded.internalId, oldIdx);
    }
    void this.closeSession(previousActiveId).catch((e) =>
      logWarn(`[AgentMode] closing empty chat during history load failed`, e)
    );
  }

  async loadNativeSessionFromHistory(
    backendId: BackendId,
    sessionId: SessionId
  ): Promise<AgentSession> {
    if (this.disposed) {
      throw new Error("AgentSessionManager has been shut down");
    }
    const requestId = ++this.latestHistoryLoadRequestId;
    const existing = this.findLiveSession(backendId, sessionId);
    if (existing) {
      this.setActiveSession(existing.internalId);
      return existing;
    }
    const previousActiveId = this.activeSessionId;
    const { entry, projectId } = await this.readNativeChatEntry(backendId, sessionId);
    const session = await this.resumeNativeChat(backendId, sessionId, entry, projectId);
    await this.opts.sessionIndex?.touch(backendId, sessionId);
    if (requestId === this.latestHistoryLoadRequestId) {
      this.setActiveSession(session.internalId);
      this.absorbIntoEmptyChat(session, previousActiveId);
      this.notify();
    }
    return session;
  }

  private async readNativeChatEntry(
    backendId: BackendId,
    sessionId: SessionId
  ): Promise<{ entry: AgentSessionIndexEntry | null; projectId: ProjectScopeId }> {
    const index = this.opts.sessionIndex;
    const entry = index ? await index.getEntry(backendId, sessionId) : null;
    const projectId: ProjectScopeId = entry?.projectId ?? GLOBAL_SCOPE;
    if (projectId !== GLOBAL_SCOPE && !getCachedProjectRecordById(projectId)) {
      new Notice("This chat belongs to a project that no longer exists.");
      throw new OrphanedProjectError(projectId);
    }
    return { entry, projectId };
  }

  private async resumeNativeChat(
    backendId: BackendId,
    sessionId: SessionId,
    entry: AgentSessionIndexEntry | null,
    projectId: ProjectScopeId
  ): Promise<AgentSession> {
    const session = await this.tryResumeSessionFromHistory(
      backendId,
      sessionId,
      projectId,
      undefined,
      undefined,
      entry?.teammate
    );
    if (!session) {
      throw new Error(`Could not resume session ${sessionId} from the ${backendId} session store.`);
    }
    this.opts.onChatReopened?.(session);
    if (entry?.title) {
      session.restoreLabel(entry.title, entry.titleSource === "user" ? "user" : "agent");
    }
    // A chat with no note keeps its reply time only in this device's index, and its first note must carry it to the others.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
    this.getSessionState(session.internalId).lastReplyAtMs ??= entry?.lastReplyAtMs;
    return session;
  }

  private async tryResumeSessionFromHistory(
    backendId: BackendId,
    sessionId: SessionId,
    projectId: ProjectScopeId,
    chatInputId?: string,
    seedSelection?: ModelSelection,
    agentSlug?: string
  ): Promise<AgentSession | null> {
    // A failed Shut down leaves the chat's session live, so reopening waits for the shutdown before deciding whether to reuse it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/812
    await this.untilChatClosed(backendId, sessionId);
    const existing = this.findLiveSession(backendId, sessionId);
    if (existing) return existing;

    const key = buildNativeChatId(backendId, sessionId);
    const inFlight = this.resumedSessionPromiseById.get(key);
    if (inFlight) return inFlight;

    const resume = this.resumeSessionFromHistory(
      backendId,
      sessionId,
      projectId,
      chatInputId,
      seedSelection,
      agentSlug
    ).finally(() => {
      if (this.resumedSessionPromiseById.get(key) === resume) {
        this.resumedSessionPromiseById.delete(key);
      }
    });
    this.resumedSessionPromiseById.set(key, resume);
    return resume;
  }

  private async reopenSession(
    session: AgentSession,
    backend: BackendProcess,
    openInput: LoadSessionInput
  ): Promise<AgentSession | null> {
    let resumeResult: LoadSessionOutput | null = null;
    let loadFailed = false;
    try {
      resumeResult = await backend.loadSession(openInput);
    } catch (err) {
      loadFailed = !(err instanceof MethodUnsupportedError);
      if (loadFailed) logWarn(`[AgentMode] loadSession failed for ${openInput.sessionId}`, err);
    }
    if (!resumeResult && !loadFailed) {
      try {
        resumeResult = await backend.resumeSession(openInput);
      } catch (err) {
        if (err instanceof MethodUnsupportedError) {
          logInfo(
            `[AgentMode] backend ${session.backendId} does not support session resume; falling back to fresh session`
          );
        } else {
          logWarn(`[AgentMode] resumeSession failed for ${openInput.sessionId}`, err);
        }
      }
    }
    if (!resumeResult) {
      await session.dispose();
      return null;
    }
    session.completeResume(resumeResult.state);
    return session;
  }

  private async untilChatClosed(backendId: BackendId, sessionId: SessionId): Promise<void> {
    for (const session of Array.from(this.sessions.values())) {
      if (session.backendId !== backendId || session.getBackendSessionId() !== sessionId) continue;
      await this.closingSessions.get(session.internalId)?.catch(() => undefined);
    }
  }

  private async resumeSessionFromHistory(
    backendId: BackendId,
    sessionId: SessionId,
    projectId: ProjectScopeId,
    chatInputId?: string,
    carriedSelection?: ModelSelection,
    agentSlug?: string
  ): Promise<AgentSession | null> {
    // A reopened chat continues on the model it last ran, not the agent's default.
    // https://github.com/logancyang/obsidian-copilot/issues/4274
    const lastModel = (await this.opts.sessionIndex?.getEntry(backendId, sessionId))?.model;
    const seedSelection =
      carriedSelection ?? (lastModel && (this.getSeedSelection(backendId, lastModel) ?? undefined));
    await this.ensureScopeInstructions(
      projectId,
      projectId === GLOBAL_SCOPE ? undefined : getCachedProjectRecordById(projectId)
    );
    const cwd = this.resolveSessionCwd(projectId);
    const descriptor = this.resolveDescriptor(backendId);
    const agent = await this.loadAgent(agentSlug);

    this.pendingCreates++;
    this.startingBackendId = backendId;
    this.notify();

    let backend: BackendProcess;
    try {
      backend = await this.ensureBackend(backendId, descriptor);
    } catch (err) {
      this.setLastError(err2String(err));
      this.finishPendingCreate();
      return null;
    }

    if (this.disposed) {
      this.finishPendingCreate();
      return null;
    }

    const internalId = uuidv4();
    const mcpServers = await this.connectCopilotMcpServer(internalId, descriptor, agentSlug);
    if (this.disposed) {
      this.finishPendingCreate();
      return null;
    }
    // The chat attaches before the backend replays its history, so replayed frames are never in flight without a handler.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/602
    const session = new AgentSession({
      backend,
      backendSessionId: sessionId,
      internalId,
      chatInputId,
      backendId,
      projectId,
      defaultModelSelection: seedSelection,
      defaultMode: this.getDefaultMode(backendId),
      cwd,
      getDescriptor: () => this.opts.resolveDescriptor(backendId),
      getDisplayName: (id) => this.resolveDescriptor(id).displayName,
      getApp: () => this.app,
      chatExtensions: this.opts.chatExtensions,
      agentSlug,
      agent,
      whenToolsLoaded: this.whenToolsLoaded,
      ...(projectId !== GLOBAL_SCOPE
        ? {
            getProjectContextUpdates: () => this.getProjectContextUpdates(internalId, projectId),
            markProjectContextUpdatesDelivered: (epoch: number) =>
              this.markProjectContextUpdatesDelivered(internalId, epoch),
          }
        : {}),
    });

    const openInput = { sessionId, cwd, projectId, mcpServers, agent: agent ?? undefined };
    if (!(await this.reopenSession(session, backend, openInput))) {
      this.opts.copilotMcpServer?.disconnect(internalId);
      this.finishPendingCreate();
      return null;
    }

    if (this.disposed) {
      await session.dispose();
      this.finishPendingCreate();
      return null;
    }

    // Apply the seed before replaying backend-specific startup config.
    // https://github.com/logancyang/obsidian-copilot/issues/3319
    await session.ready;

    if (descriptor.applyInitialSessionConfig) {
      try {
        await descriptor.applyInitialSessionConfig(session, getSettings(), seedSelection);
      } catch (e) {
        logWarn(
          `[AgentMode] applyInitialSessionConfig failed for resumed ${backendId} session; continuing`,
          e
        );
      }
    }
    await replayPersistedMode(session, this.getDefaultMode(backendId));
    if (this.disposed) {
      await session.dispose();
      this.finishPendingCreate();
      return null;
    }
    if (projectId !== GLOBAL_SCOPE) {
      this.lastSeenProjectContentEpochBySession.set(internalId, RESUMED_SESSION_BEHIND_EPOCH);
    }
    this.sessions.set(session.internalId, session);
    this.chatUIStates.set(
      session.internalId,
      new AgentChatUIState(session, agent ? this.opts.teammateAccess : undefined)
    );
    this.detachedSessionIds.delete(session.internalId);
    this.attachAutoSave(session);
    this.attachAttentionTracking(session);
    this.lastError = null;
    this.finishPendingCreate();
    logInfo(
      `[AgentMode] resumed session (internal=${session.internalId} backend-id=${sessionId} backend=${backendId})`
    );
    return session;
  }

  private attachAutoSave(session: AgentSession): void {
    const persistence = this.opts.persistenceManager;
    const index = this.opts.sessionIndex;
    if (!persistence && !index) return;

    const trigger = () => {
      this.scheduleAutoSave(session);
      this.scheduleIndexTouch(session);
    };
    const unsubscribe = session.subscribe({
      onMessagesChanged: trigger,
      // A task-only change (a subagent's transcript, a status flip, a file-change capture) must
      // schedule the save that persists its sidecar, even when the main transcript is quiet.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      onTasksChanged: trigger,
      onStatusChanged: () => {},
      onLabelChanged: trigger,
      onModelChanged: () => {
        const model = session.getState()?.model?.current;
        if (model) void this.recordUnsentChatAgent(session, model);
      },
      onPromptSent: () => {
        this.getSessionState(session.internalId).withholdsSessionId = false;
        // A continuous response can keep resetting the debounce before the first question ever reaches Recent.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
        void this.flushIndexTouch(session).catch((error) =>
          logWarn("[AgentMode] Could not index sent message", error)
        );
        // A late reply must not undo Archive. Only a new send restores the chat. https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
        this.unarchiveSavedChat(session);
        this.unarchiveSessionProject(session);
      },
    });
    this.getSessionState(session.internalId).unsub = unsubscribe;
  }

  // An archived project hides its chats, so sending in one unarchives the project to keep the chat listed.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/806
  private unarchiveSessionProject(session: AgentSession): void {
    const { projectId } = session;
    if (getCachedProjectRecordById(projectId)?.project.archivedAt === undefined) return;
    ProjectFileManager.getInstance(this.app)
      .setProjectArchived(projectId, false)
      .catch((e) => logWarn(`[AgentMode] unarchive on send failed for project ${projectId}`, e));
  }

  // The note write joins the chat's save chain so it never interleaves with an autosave rewriting the same note.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/805
  private unarchiveSavedChat(session: AgentSession): void {
    const persistence = this.opts.persistenceManager;
    const state = this.getSessionState(session.internalId);
    const path = state.source?.path;
    if (!persistence || !path) return;
    const unarchive = async () => {
      const frontmatter = await this.readChatFrontmatter(path);
      if (parseChatTimestamp(frontmatter?.archivedAt) === undefined) return;
      await persistence.setArchivedAt(path, null);
    };
    state.saving = (state.saving ?? Promise.resolve())
      .then(unarchive)
      .catch((e) => logWarn(`[AgentMode] unarchive on send failed for ${path}`, e));
  }

  private scheduleAutoSave(session: AgentSession): void {
    const state = this.getSessionState(session.internalId);
    // Manual Save opts this chat into keeping its note current.
    // https://github.com/logancyang/obsidian-copilot/issues/3225
    if (!getSettings().autosaveChat && !state.source) return;
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = window.setTimeout(() => {
      state.timer = undefined;
      this.flushAutoSave(session).catch((e) =>
        logWarn(`[AgentMode] auto-save failed for ${session.internalId}`, e)
      );
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  private scheduleIndexTouch(session: AgentSession): void {
    if (!this.opts.sessionIndex) return;
    const state = this.getSessionState(session.internalId);
    if (state.indexTimer) window.clearTimeout(state.indexTimer);
    state.indexTimer = window.setTimeout(() => {
      state.indexTimer = undefined;
      this.flushIndexTouch(session).catch((e) =>
        logWarn(`[AgentMode] session-index update failed for ${session.internalId}`, e)
      );
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  private async flushIndexTouch(session: AgentSession): Promise<void> {
    const index = this.opts.sessionIndex;
    if (!index) return;
    if (!this.sessions.has(session.internalId)) return;
    if (this.sessionState.get(session.internalId)?.withholdsSessionId) return;
    const sessionId = session.getBackendSessionId();
    if (!sessionId) return;
    const messages = session.store.getDisplayMessages();
    if (messages.length === 0) return;
    const now = Date.now();
    const label = session.getLabel();
    const title = label ?? deriveChatTitleFromMessages(messages);
    const titleSource: "user" | "agent" | undefined = !title
      ? undefined
      : label && session.getLabelSource() === "user"
        ? "user"
        : "agent";
    const state = this.sessionState.get(session.internalId);
    await index.recordSession({
      backendId: session.backendId,
      sessionId,
      title,
      titleSource,
      createdAtMs: messages[0]?.timestamp?.epoch ?? now,
      lastAccessedAtMs: now,
      lastMessageAtMs: messages.at(-1)?.timestamp?.epoch,
      lastMessage: summarizeLastMessage(messages, this.resolvePreviewImage),
      projectId: session.projectId === GLOBAL_SCOPE ? undefined : session.projectId,
      model: session.getState()?.model?.current,
      teammate: session.agentSlug ?? undefined,
      // A backend can send a reply's last chunks after its turn ends, and the chat shows them.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1059
      reply:
        state?.repliedThisRun && session.getStatus() === "idle"
          ? this.summarizeReply(session)
          : undefined,
    });
    // The note now points at the session that replaced its unresumable one, so the old entry would list the chat twice.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/902
    if (state?.replacedSessionId) {
      await index.deleteSession(session.backendId, state.replacedSessionId);
      state.replacedSessionId = undefined;
    }
    // A chat without a note has no metadata-cache event, so the chat lists only learn of it here.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/801
    this.markHistoryChanged();
  }

  saveActiveSession(): Promise<{ path: string } | null> {
    const session = this.getActiveSession();
    return session ? this.saveSessionNow(session) : Promise.resolve(null);
  }

  private async saveSessionNow(session: AgentSession): Promise<{ path: string } | null> {
    const state = this.sessionState.get(session.internalId);
    if (state?.timer) {
      window.clearTimeout(state.timer);
      state.timer = undefined;
    }
    const result = await this.flushAutoSave(session);
    this.scheduleAutoSave(session);
    return result;
  }

  getSessionSourcePath(internalId: string): string {
    const state = this.sessionState.get(internalId);
    return state?.source?.path ?? "";
  }

  // One save chain per chat: each save runs after the previous one, and state.saving holds the
  // tail so close and delete wait for every save that already started.
  // https://github.com/logancyang/obsidian-copilot/issues/2888
  private flushAutoSave(session: AgentSession): Promise<{ path: string } | null> {
    const state = this.getSessionState(session.internalId);
    const previous = state.saving;
    const run = previous
      ? previous.then(() => this.writeSession(session))
      : this.writeSession(session);
    state.saving = run.catch(() => {});
    return run;
  }

  private async writeSession(session: AgentSession): Promise<{ path: string } | null> {
    const persistence = this.opts.persistenceManager;
    if (!persistence) return null;
    if (!this.sessions.has(session.internalId)) return null;

    const messages = session.store.getDisplayMessages();
    if (messages.length === 0) return null;

    const state = this.getSessionState(session.internalId);
    const previousSourcePath = this.getSessionSourcePath(session.internalId);
    // A title edited in the note's Properties since this chat last loaded or saved it is the chat's title now, not one to overwrite.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/815
    if (previousSourcePath) {
      const topic = (await this.readChatFrontmatter(previousSourcePath))?.topic;
      if (typeof topic === "string" && topic.trim() && topic.trim() !== state.savedLabel) {
        session.setLabel(topic);
      }
    }
    const label = session.getLabel();
    const sessionId = state.withholdsSessionId ? null : session.getBackendSessionId();
    const usage = session.getSessionUsage();
    const chatStates = session.getNoteChatStates();
    const taskState = session.getTaskPersistence();
    const taskRevision = session.getTaskRevision();
    // Serialize at capture time, before any await: the display views share parts arrays
    // with the live stores, so a backend event landing during the note save's I/O would
    // otherwise mutate what the sidecar records; a torn snapshot of pre-event metadata
    // over a post-event transcript. The signature is computed from the same capture, so
    // note and sidecar always describe one moment. https://github.com/logancyang/obsidian-copilot/issues/5067
    const taskEmpty = isEmptyTaskState(taskState);
    const taskJson = taskEmpty ? undefined : stringifyTaskState(taskState);
    const signature = this.saveSignature(
      label,
      sessionId,
      messages,
      usage,
      chatStates,
      state.lastReplyAtMs,
      taskState,
      taskRevision
    );
    if (state.signature === signature) {
      // A sidecar write that failed is retried on the next save even when nothing else changed.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      this.retrySidecarIfNeeded(state);
      return state.source ?? null;
    }

    const result = await persistence.saveSession(messages, session.backendId, {
      label,
      existingPath: this.getSessionSourcePath(session.internalId) || undefined,
      sessionId,
      projectId: session.projectId,
      usage: usage ?? undefined,
      model: session.getState()?.model?.current,
      carriedMessages: state.withholdsSessionId ? undefined : state.carriedMessages,
      agent: session.agentSlug,
      chatStates,
      lastReplyAt: state.lastReplyAtMs,
    });
    if (result) {
      state.source = this.app.vault.getAbstractFileByPath(result.path) ?? result;
      state.signature = signature;
      state.savedLabel = label;
      // The first successful save changes relative-link resolution in the mounted chat
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/539
      // and adds the chat to the saved lists, which reload on the history revision.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/803
      if (previousSourcePath !== result.path) this.markHistoryChanged();
      // Task cards persist in a sidecar beside the note. An empty store removes a stale
      // sidecar so a chat that stopped running subagents does not resurrect old cards, but
      // only when the prior file state is trusted: an unread or refused prior says nothing,
      // so the delete branch preserves it, and a new capture replaces it through the trash
      // instead of overwriting it. The write joins a per-chat tail that close and delete
      // await, and a failed operation re-arms for the next save. The JSON was serialized at
      // capture time, above; this only enqueues it.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      let sidecarOp: "write" | "replace" | "delete" | "preserve" = "write";
      if (taskEmpty) {
        sidecarOp = state.sidecarUnreliable ? "preserve" : "delete";
      } else if (state.sidecarUnreliable) {
        sidecarOp = "replace";
      }
      this.queueSidecarWrite(state, result.path, sidecarOp, taskJson);
    }
    return result;
  }

  // The sidecar write joins a per-chat tail: two overlapping saves never interleave writes to the
  // same file, close and delete can await it, and a failed operation re-arms for the next save.
  // The JSON arrives already serialized at capture time (writeSession), so what the sidecar
  // records is exactly the capture the signature describes. Every enqueue bumps the sequence;
  // a retry or write whose sequence is no longer current is stale and must not touch the file.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  private queueSidecarWrite(
    state: {
      sidecarSaving?: Promise<unknown>;
      sidecarSeq?: number;
      sidecarRetry?:
        | { delete: true; seq: number }
        | { replace: true; json: string; seq: number }
        | { json: string; seq: number };
      sidecarUnreliable?: boolean;
    },
    notePath: string,
    op: "write" | "replace" | "delete" | "preserve",
    json: string | undefined
  ): void {
    const persistence = this.opts.persistenceManager;
    if (!persistence) return;
    // A sidecar whose prior state could not be vouched for is preserved, not deleted: an
    // empty store then proves nothing about the file. Any armed retry carries a capture
    // older than this decision, so it is disarmed too.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    if (op === "preserve") {
      state.sidecarRetry = undefined;
      return;
    }
    // An oversized payload is never written: parse would refuse it on the next open,
    // freezing the sidecar at data no version can render. Skipping keeps any older, still
    // parseable sidecar as stale-but-recoverable instead.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    if (json !== undefined && json.length > MAX_SIDECAR_CHARS) {
      logWarn(
        `[AgentMode] task sidecar for ${notePath} exceeds ${MAX_SIDECAR_CHARS} characters; not writing it`
      );
      return;
    }
    const seq = (state.sidecarSeq = (state.sidecarSeq ?? 0) + 1);
    state.sidecarRetry = undefined;
    const retry:
      | { delete: true; seq: number }
      | { replace: true; json: string; seq: number }
      | { json: string; seq: number } =
      op === "delete"
        ? { delete: true, seq }
        : op === "replace"
          ? { replace: true, json: json!, seq }
          : { json: json!, seq };
    const run = () => {
      if (seq !== state.sidecarSeq) return Promise.resolve(true);
      if (op === "delete") return persistence.deleteTaskSidecar(notePath);
      // A replace trashes the prior file first: an unread or refused snapshot stays
      // recoverable while the new capture lands, and a failed trash leaves the file
      // untouched so the armed retry re-runs trash-then-write.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      if (op === "replace")
        return persistence
          .trashTaskSidecar(notePath)
          .then((trashed) =>
            trashed === true ? persistence.writeTaskSidecar(notePath, json!) : false
          );
      return persistence.writeTaskSidecar(notePath, json!);
    };
    state.sidecarSaving = (state.sidecarSaving ?? Promise.resolve())
      .then(run)
      .then((ok) => {
        if (seq !== state.sidecarSeq) return;
        // A landed write or replace makes the sidecar this version's own data, so a later
        // empty store is real evidence and the delete branch may run again.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        if (ok === true && op !== "delete") state.sidecarUnreliable = false;
        state.sidecarRetry = ok === false ? retry : undefined;
      })
      .catch(() => {
        if (seq === state.sidecarSeq) state.sidecarRetry = retry;
      });
  }

  private retrySidecarIfNeeded(state: {
    sidecarSaving?: Promise<unknown>;
    sidecarSeq?: number;
    sidecarRetry?:
      | { delete: true; seq: number }
      | { replace: true; json: string; seq: number }
      | { json: string; seq: number };
    sidecarUnreliable?: boolean;
    source?: { path: string };
  }): void {
    const persistence = this.opts.persistenceManager;
    const retry = state.sidecarRetry;
    const path = state.source?.path;
    if (!persistence || !retry || !path) return;
    // A retry older than the newest capture is stale by definition: a newer write or
    // delete has superseded it, and firing the older JSON would regress the sidecar
    // until the next task change.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    if (retry.seq !== state.sidecarSeq) {
      state.sidecarRetry = undefined;
      return;
    }
    state.sidecarRetry = undefined;
    const run = () => {
      if (retry.seq !== state.sidecarSeq) return Promise.resolve(true);
      if ("delete" in retry) return persistence.deleteTaskSidecar(path);
      // A retried replace re-runs trash-then-write, so the prior file is never overwritten
      // while its recoverable copy is still in hand.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      if ("replace" in retry)
        return persistence
          .trashTaskSidecar(path)
          .then((trashed) =>
            trashed === true ? persistence.writeTaskSidecar(path, retry.json) : false
          );
      return persistence.writeTaskSidecar(path, retry.json);
    };
    state.sidecarSaving = (state.sidecarSaving ?? Promise.resolve())
      .then(run)
      .then((ok) => {
        // A landed retry write or replace has the same effect as the first: the sidecar is
        // this version's own data.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        if (ok === true && "json" in retry) state.sidecarUnreliable = false;
        if (ok === false && retry.seq === state.sidecarSeq) state.sidecarRetry = retry;
      })
      .catch(() => {
        if (retry.seq === state.sidecarSeq) state.sidecarRetry = retry;
      });
  }

  // A test seam: resolves when this chat's sidecar write tail has drained, so tests can wait
  // for every queued sidecar operation instead of counting ticks.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  whenSidecarTailDrains(internalId: string): Promise<void> {
    const state = this.getSessionState(internalId);
    return (state.sidecarSaving ?? Promise.resolve()).then(() => undefined);
  }

  private saveSignature(
    label: string | null,
    sessionId: string | null,
    messages: readonly AgentChatMessage[],
    usage: SessionUsage | null,
    chatStates: SavedChatStates,
    lastReplyAtMs: number | undefined,
    taskState: PersistedTaskState,
    taskRevision: number
  ): string {
    const last = messages[messages.length - 1];
    // The note lists each reply's tools, so a tool call that adds no text still needs a save.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/906
    const toolsSig = last ? toolsUsedLines(last, getVaultBase(this.app)).join("|") : "";
    // A custom agent's saves reach the reply when its turn ends, after its text and tools.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/942
    // An @-mentioned agent's run changes on the message that asked it, which later messages may follow.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/944
    const mentionsSig = JSON.stringify(messages.flatMap((m) => m.agentMentions ?? []));
    // Dismissing a card changes only the state the note keeps for it, which still needs a save.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/941
    // A task's status, transcript or metadata can change without the main reply changing, so the
    // task store joins the signature: the revision counter is the exact signal (it bumps on every
    // task notification, metadata-only changes included) and the content fingerprint is the cheap
    // shape check beside it.
    return `${label ?? ""}-${sessionId ?? ""}-${messages.length}-${
      last?.message ?? ""
    }-${toolsSig}-${last?.memorySaves?.length ?? 0}-${mentionsSig}-${usage?.updatedAt ?? ""}-${JSON.stringify(chatStates)}-${lastReplyAtMs ?? ""}-${taskStateSignature(taskState)}-r${taskRevision}`;
  }

  private async drainAutoSave(session: AgentSession): Promise<void> {
    // endTask launches a task's file capture without awaiting it, so a chat can close while
    // the capture is still reading the vault; wait for in-flight captures before the state
    // drains, or the save their late change schedules is abandoned with the session.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    await session.whenTaskFileCapturesDrain();
    const state = this.sessionState.get(session.internalId);
    if (!state) return;
    // A pass can append work while it waits: an armed debounce timer can fire mid-await and
    // chain a new save off the old tail, and the capture drain's late notify can arm one.
    // Each pass disarms the timers, flushes, and awaits the tails as they now stand, then
    // runs again while the debounce timer is armed or a save was appended during its own
    // awaits; a pass where neither happened is the quiescent one. One pass could return
    // while a newer note save was still in flight, and close the chat mid-write. The check
    // reads the state captured when the drain began; a backend-exit detach racing it is left
    // to writeSession's sessions guard, since a save chained after the session leaves the
    // map cannot write.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    for (;;) {
      const tail = state.saving;
      if (state.indexTimer) {
        window.clearTimeout(state.indexTimer);
        state.indexTimer = undefined;
        try {
          await this.flushIndexTouch(session);
        } catch (e) {
          logWarn(`[AgentMode] drain session-index update failed for ${session.internalId}`, e);
        }
      }
      // A save that already started is in neither timer; closing must still wait for it.
      // https://github.com/logancyang/obsidian-copilot/issues/2888
      let settled: Promise<unknown> | undefined = tail;
      if (state.timer) {
        window.clearTimeout(state.timer);
        state.timer = undefined;
        settled = this.flushAutoSave(session);
      }
      try {
        await settled;
      } catch (e) {
        logWarn(`[AgentMode] drain auto-save failed for ${session.internalId}`, e);
      }
      // A sidecar write in flight must settle before the session goes away, and a failed one
      // gets its last retry here, or the sidecar would silently stay stale until the next open
      // save. The flush's own save may have queued a sidecar write; the session is going away,
      // so the tail settles here too, or the last write is abandoned mid-flight (its signature
      // already advanced) and its retry arms into a state object nothing will read again.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      await state.sidecarSaving;
      this.retrySidecarIfNeeded(state);
      await state.sidecarSaving;
      // The pass compares against the tail it started with: a timer that fired mid-pass has
      // chained a new save onto state.saving, and that save is work this pass never awaited.
      // A failed sidecar retry is deliberately not part of the check: a retry acts at most
      // once per pass and a failing one re-arms for the next save, so the loop never takes
      // another pass for the retry alone. An index timer is not checked either: the
      // pass-start branch above flushes one armed when the drain began, and one armed
      // mid-pass is left to detach rather than hold a closing chat's teardown open for a
      // Recent-list update.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      if (!state.timer && state.saving === tail) break;
    }
  }

  private detachAutoSave(internalId: string): void {
    const state = this.sessionState.get(internalId);
    if (!state) return;
    this.stopAutoSave(state);
    state.attentionUnsub?.();
    this.sessionState.delete(internalId);
  }

  private stopAutoSave(state: { timer?: number; indexTimer?: number; unsub?: () => void }): void {
    window.clearTimeout(state.timer);
    state.timer = undefined;
    window.clearTimeout(state.indexTimer);
    state.indexTimer = undefined;
    state.unsub?.();
    state.unsub = undefined;
  }

  private attachAttentionTracking(session: AgentSession): void {
    let prev = session.getStatus();
    let tasksRunning = hasRunningTask(session);
    const unsubscribe = session.subscribe({
      onMessagesChanged: () => {},
      onTasksChanged: () => {
        if (hasRunningTask(session) === tasksRunning) return;
        tasksRunning = !tasksRunning;
        this.notify();
      },
      // A dropped connection ends an idle chat's subagents with no reply to wait for and no status change. https://github.com/Brevilabs/obsidian-copilot-private/issues/175
      onDisconnected: () => void this.flushDeferredBackendRestartIfReady(session.backendId),
      onPromptSent: () => {
        this.promptedChatInputIds.add(session.chatInputId);
      },
      onStatusChanged: (next) => {
        const wasRunning = prev === "running";
        const isRunning = next === "running";
        // Allow, deny and Stop each resume the waiting turn; a turn that fails while waiting keeps the chat unread.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1063
        const answered = prev === "awaiting_permission" && isRunning;
        prev = next;
        if (answered) this.endWait(session);
        void this.flushDeferredBackendRestartIfReady(session.backendId);
        // Only a turn that actually ran can newly demand attention.
        // https://github.com/logancyang/obsidian-copilot/issues/2987
        const wantsUser = wasRunning && ATTENTION_TRIGGER_STATUSES.has(next);
        if (wantsUser) {
          this.signalSessionNeedsAttention(session);
          this.recordTurnEnd(session);
        }
        if (wasRunning !== isRunning) this.notify();
        else this.trackIdleSessions();
      },
    });
    this.getSessionState(session.internalId).attentionUnsub = unsubscribe;
  }

  private endWait(session: AgentSession): void {
    session.clearNeedsAttention();
    const index = this.opts.sessionIndex;
    const sessionId = session.getBackendSessionId();
    if (!index || !sessionId) return;
    void index.endWait(session.backendId, sessionId).then((ended) => {
      if (ended) this.markHistoryChanged();
    });
  }

  private recordTurnEnd(session: AgentSession): void {
    const state = this.getSessionState(session.internalId);
    const atMs = Date.now();
    // Another device lists a chat by the reply time in its note, and the reply's text can be saved before its turn ends.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
    state.lastReplyAtMs = atMs;
    this.scheduleAutoSave(session);
    const index = this.opts.sessionIndex;
    if (!index) return;
    const reply = this.summarizeReply(session);
    state.repliedThisRun = true;
    const replyFiles = this.takeUnlistedFileChanges(session);
    const record = async () => {
      // A first turn can end before its debounced index entry is written, and the reply needs that entry.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1059
      await this.flushIndexTouch(session);
      const sessionId = session.getBackendSessionId();
      if (!sessionId) return;
      await index.recordReply(
        session.backendId,
        sessionId,
        reply,
        session.getNeedsAttention(),
        atMs,
        replyFiles
      );
      this.markHistoryChanged();
      // Stop hands the chat back before its reply has read the changed files, so they are listed once that reply closes.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1064
      await session.whenReplyClosed();
      const lateFiles = this.takeUnlistedFileChanges(session);
      if (lateFiles.length === 0) return;
      if (await index.addChangedFiles(session.backendId, sessionId, lateFiles)) {
        this.markHistoryChanged();
      }
    };
    record().catch((e) =>
      logWarn(`[AgentMode] saving the reply failed for ${session.internalId}`, e)
    );
  }

  // A chat working through subagents ends several replies before it goes idle, and each one's files belong on its card;
  // a Claude subagent's own edits are kept in its task's messages, not the chat's.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1064
  private takeUnlistedFileChanges(session: AgentSession): readonly (readonly TurnFileChange[])[] {
    const taskMessages = session
      .getTasks()
      .flatMap((task) => session.getTaskMessages(task.toolCallId));
    return [...session.store.getDisplayMessages(), ...taskMessages].flatMap(({ fileChanges }) => {
      if (!fileChanges || this.listedFileChanges.has(fileChanges)) return [];
      this.listedFileChanges.add(fileChanges);
      return [fileChanges];
    });
  }

  private readonly resolvePreviewImage = (linkpath: string) =>
    this.app.metadataCache.getFirstLinkpathDest(linkpath, "");

  private summarizeReply(session: AgentSession): ChatReply {
    return summarizeTurnEnd(session, this.resolvePreviewImage, getVaultBase(this.app));
  }

  private isSessionFocused(session: AgentSession): boolean {
    if (this.activeSessionId !== session.internalId) return false;
    // A sidebar input can own keyboard focus while Obsidian keeps the center
    // editor as its most recent leaf. https://github.com/logancyang/obsidian-copilot/issues/2987
    return this.app.workspace.getLeavesOfType(CHAT_AGENT_VIEWTYPE).some((leaf) => {
      const container = leaf.view.containerEl;
      const doc = container.doc;
      const activeElement = doc.activeElement;
      return doc.hasFocus() && activeElement !== null && container.contains(activeElement);
    });
  }

  private signalSessionNeedsAttention(session: AgentSession): void {
    // The dot identifies a different Agent tab that wants the user; keyboard
    // focus does not change which tab is selected. https://github.com/logancyang/obsidian-copilot/issues/2987
    if (this.activeSessionId !== session.internalId) session.markNeedsAttention();
    // Sound follows real focus so a selected but unattended chat can still
    // call the user back. https://github.com/logancyang/obsidian-copilot/issues/2987
    if (this.isSessionFocused(session)) return;
    this.playConfiguredNotificationSound();
  }

  private playConfiguredNotificationSound(): void {
    const { notificationSound, notificationSoundId } = getSettings().agentMode;
    if (!notificationSound) return;
    playNotificationSound(notificationSoundId);
  }

  private wireProcessCallbacks(backendId: BackendId, proc: BackendProcess): void {
    proc.setPermissionPrompter(this.opts.permissionPrompter);
    proc.setUnhealthyHandler?.(() => {
      if (this.disposed || this.backends.get(backendId) !== proc) return;
      // The rejected turn must finish writing its error before replacement.
      // restartBackend defers while that session is running.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/561
      void this.restartBackend(backendId, "internal service stopped").catch((err) => {
        this.setLastError(err2String(err));
        logError(`[AgentMode] ${backendId} internal service restart failed`, err);
      });
    });
    if (this.opts.askUserQuestionPrompter) {
      proc.setAskUserQuestionPrompter?.(this.opts.askUserQuestionPrompter);
    }
  }

  private async ensureBackend(
    backendId: BackendId,
    descriptor: BackendDescriptor
  ): Promise<BackendProcess> {
    await this.opts.beforeBackendStart?.(backendId);
    if (this.disposed) throw new Error("AgentSessionManager has been shut down");
    const existing = this.backends.get(backendId);
    if (existing && existing.isRunning()) return existing;
    const inflight = this.starting.get(backendId);
    if (inflight) return inflight;
    const startPromise = (async () => {
      if (!this.isPreloadReady(backendId)) {
        await this.preloader.preload(backendId);
      }

      const warm = this.preloader.takeWarm(backendId);
      if (warm) {
        this.wireProcessCallbacks(backendId, warm.proc);
        this.installBackendExitHandler(backendId, warm.proc, descriptor);
        this.backends.set(backendId, warm.proc);
        return warm.proc;
      }

      // Validate the selected installation only when launching it. A running
      // process keeps its version when settings select a different executable.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/531
      const installState = descriptor.getInstallState(getSettings());
      if (installState.kind === "incompatible") throw new Error(installState.message);

      const proc = descriptor.createBackendProcess({
        ...this.opts.backendStartServices,
        app: this.app,
        descriptor,
        copilotMcpServer: this.opts.copilotMcpServer,
      });
      if (proc.start) await proc.start();
      this.wireProcessCallbacks(backendId, proc);
      this.installBackendExitHandler(backendId, proc, descriptor);
      this.backends.set(backendId, proc);
      return proc;
    })();
    this.starting.set(backendId, startPromise);
    try {
      return await startPromise;
    } finally {
      this.starting.delete(backendId);
    }
  }

  private installBackendExitHandler(
    backendId: BackendId,
    proc: BackendProcess,
    descriptor: BackendDescriptor
  ): void {
    proc.onExit(() => {
      if (this.backends.get(backendId) === proc) {
        this.backends.delete(backendId);
        // Retry spawns from current settings; a dead generation has no config left to apply.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
        this.heldConfigChanges.delete(backendId);
      }
      for (const entry of Array.from(this.unlistedSessions.values())) {
        if (entry?.backend !== proc) continue;
        entry.session.cancel().catch(() => {});
        entry.session.dispose().catch(() => {});
      }
      const dead = Array.from(this.sessions.values()).filter((s) => s.backendId === backendId);
      if (dead.length === 0) return;
      for (const s of dead) {
        this.detachAutoSave(s.internalId);
        this.opts.copilotMcpServer?.disconnect(s.internalId);
        this.sessions.delete(s.internalId);
        this.chatUIStates.delete(s.internalId);
        this.lastSeenProjectContentEpochBySession.delete(s.internalId);
        this.detachedSessionIds.delete(s.internalId);
        if (this.lastActiveByScope.get(s.projectId) === s.internalId) {
          this.lastActiveByScope.delete(s.projectId);
        }
        s.cancel().catch(() => {});
        s.dispose().catch(() => {});
      }
      if (this.activeSessionId && !this.sessions.has(this.activeSessionId)) {
        let next: AgentSession | undefined;
        for (const s of this.sessions.values()) {
          if (!this.detachedSessionIds.has(s.internalId)) {
            next = s;
            break;
          }
        }
        this.activeSessionId = next?.internalId ?? null;
        if (next) {
          this.activeProjectId = next.projectId;
          this.scopeSeq++;
        }
      }
      this.setLastError(`${descriptor.displayName} stopped unexpectedly.`);
      this.notify();
    });
  }

  private hasBusySession(backendId: BackendId): boolean {
    const busy = (session: AgentSession) => {
      const status = session.getStatus();
      return (
        status === "starting" ||
        status === "running" ||
        status === "awaiting_permission" ||
        hasRunningSubagent(session)
      );
    };
    // A restart closes the chat that asked an agent and stops the agent, so a working asked agent holds a deferred restart of either backend.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/945
    const askedAgentBusy = Array.from(this.unlistedSessions.values()).some(
      (entry) =>
        entry !== null &&
        (entry.session.backendId === backendId || entry.askedFrom === backendId) &&
        busy(entry.session)
    );
    return (
      askedAgentBusy ||
      Array.from(this.sessions.values()).some(
        (session) => session.backendId === backendId && busy(session)
      )
    );
  }

  private async flushDeferredBackendRestartIfReady(backendId: BackendId): Promise<void> {
    const pending = this.pendingBackendRestarts.get(backendId);
    if (!pending) return;
    if (!pending.immediate && this.hasBusySession(backendId)) return;
    this.pendingBackendRestarts.delete(backendId);
    try {
      await this.restartBackendNow(backendId, pending.reason, pending.immediate);
    } catch (err) {
      this.setLastError(err2String(err));
      logError(`[AgentMode] deferred ${backendId} backend restart failed`, err);
      this.notify();
    }
  }

  /**
   * A restart kills the process, not the conversation: resume through the backend's own store,
   * falling back to a fresh session when there is nothing to resume.
   * https://github.com/Brevilabs/obsidian-copilot-private/issues/475
   */
  private async rebuildReplacedSession(
    backendId: BackendId,
    projectId: ProjectScopeId,
    chatInputId: string | undefined,
    resumableSessionId: SessionId | undefined,
    label: string | null,
    labelSource: "user" | "agent" | null,
    carriedSelection?: ModelSelection,
    agentSlug?: string
  ): Promise<AgentSession> {
    // A model-setting change can trigger this restart, so validate the carried
    // selection before seeding either the resumed or the fallback session.
    // https://github.com/logancyang/obsidian-copilot/issues/3319
    const seedSelection = carriedSelection
      ? (this.getSeedSelection(backendId, carriedSelection) ?? undefined)
      : undefined;
    if (resumableSessionId) {
      const resumed = await this.tryResumeSessionFromHistory(
        backendId,
        resumableSessionId,
        projectId,
        chatInputId,
        seedSelection,
        agentSlug
      ).catch((e) => {
        logWarn(`[AgentMode] resume after ${backendId} restart failed`, e);
        return null;
      });
      if (resumed) {
        if (label && !resumed.getLabel()) resumed.restoreLabel(label, labelSource ?? "agent");
        return resumed;
      }
    }
    const created = await this.createSession(
      backendId,
      projectId,
      seedSelection,
      chatInputId,
      agentSlug
    );
    if (label) created.restoreLabel(label, labelSource ?? "agent");
    return created;
  }

  private async restartBackendNow(
    backendId: BackendId,
    reason: string,
    immediate = false
  ): Promise<void> {
    if (this.restartingBackends.has(backendId)) {
      const prev = this.pendingBackendRestarts.get(backendId);
      this.pendingBackendRestarts.set(backendId, {
        reason: prev ? `${prev.reason}; ${reason}` : reason,
        immediate: (prev?.immediate ?? false) || immediate,
      });
      // A Search scope change queued behind another refresh must keep its
      // non-deferrable privacy semantics when the first refresh completes.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/121
      return;
    }
    const proc = this.backends.get(backendId);
    if (!proc) return;
    this.restartingBackends.add(backendId);
    // Every restart rebuilds spawn config from current settings, so nothing is
    // held once one runs — including restarts this hold never asked for, such
    // as a tightened privacy boundary or a binary that changed underneath.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
    this.heldConfigChanges.delete(backendId);
    logInfo(`[AgentMode] restarting ${backendId} backend: ${reason}`);
    const retainedChatInputIds: string[] = [];
    let selectionCleared = false;
    let reselectId: string | null = null;
    try {
      const affected = Array.from(this.sessions.values()).filter((s) => s.backendId === backendId);
      // Stop the producers before the drain: the quiescence loop keeps flushing the save
      // tails a running reply keeps appending, and this restart is about to cancel those
      // turns anyway. Without this, an immediate restart (deferWhileBusy: false, the
      // self-host-mode toggle) blocks behind the running reply and rewrites the note and
      // sidecar until the stream ends.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      for (const session of affected) {
        try {
          await session.cancel();
        } catch (e) {
          logWarn(`[AgentMode] cancel during ${backendId} restart failed`, e);
        }
      }
      // A chat's first save can still be pending, and its note must exist before the note is read below.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/742
      for (const session of affected) await this.drainAutoSave(session);
      const activeSessionId = this.activeSessionId;
      // Every affected composer must stay owned across the gap, including tabs
      // outside the active scope, or the draft store prunes their unsent text.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/475
      const replacements = this.isBackendInstalled(backendId)
        ? affected.map((session) => ({
            internalId: session.internalId,
            projectId: session.projectId,
            chatInputId: session.chatInputId,
            // A chat whose agent has received no message has nothing to resume, and resuming its empty session would drop the history its first message owes the agent.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
            resumableSessionId: this.sessionState.get(session.internalId)?.withholdsSessionId
              ? undefined
              : (session.getBackendSessionId() ?? undefined),
            label: session.getLabel(),
            labelSource: session.getLabelSource(),
            // The displayed selection is otherwise lost when the process restarts.
            // https://github.com/logancyang/obsidian-copilot/issues/3319
            seedSelection: session.getState()?.model?.current,
            agentSlug: session.agentSlug ?? undefined,
            detached: this.detachedSessionIds.has(session.internalId),
            recoveryMessages:
              session.getStatus() === "error" ? session.store.getDisplayMessages() : undefined,
            // A card that just connected a service is why the user reloads, and its outcome is still owed to the agent.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/860
            chatStates: session.getReloadableChatStates(),
            notePath: this.getSessionSourcePath(session.internalId),
          }))
        : [];
      for (const replacement of replacements) {
        retainedChatInputIds.push(replacement.chatInputId);
        this.retainedChatInputIds.add(replacement.chatInputId);
      }
      // Closing the selected chat would select another agent's chat until the rebuild, and a message sent then runs there.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/877
      if (replacements.some((r) => r.internalId === activeSessionId)) {
        this.activeSessionId = null;
        selectionCleared = true;
      }
      for (const session of affected) {
        await this.closeSession(session.internalId);
      }
      await proc.shutdown();
      if (this.backends.get(backendId) === proc) {
        this.backends.delete(backendId);
      }
      this.preloader.clearCached(backendId);
      new Notice(`${this.resolveDescriptor(backendId).displayName} refreshed.`);
      if (!this.disposed && this.isBackendInstalled(backendId)) {
        const probe = this.preloader.preload(backendId);
        this.registerPreload(backendId, probe);
        if (replacements.length > 0 && !this.disposed) {
          await probe;
          for (const replacement of replacements) {
            const rebuilt = await this.rebuildReplacedSession(
              backendId,
              replacement.projectId,
              replacement.chatInputId,
              replacement.resumableSessionId,
              replacement.label,
              replacement.labelSource,
              replacement.seedSelection,
              replacement.agentSlug
            );
            const resumed = rebuilt.getBackendSessionId() === replacement.resumableSessionId;
            const note = this.app.vault.getAbstractFileByPath(replacement.notePath);
            if (note instanceof TFile && this.opts.persistenceManager) {
              // A saved chat comes back the way Recent Chats reopens it, or the next autosave writes a duplicate note stamped with the replay time.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/742
              // One unreadable note must not abort the loop and drop every later tab on this backend.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/742
              const loaded = await this.opts.persistenceManager.loadFile(note).catch((e) => {
                logWarn(`[AgentMode] reloading ${note.path} after ${backendId} restart failed`, e);
                return null;
              });
              if (loaded) this.restoreFromNote(rebuilt, resumed, note, loaded);
            }
            if (resumed && replacement.recoveryMessages?.length) {
              // A fresh fallback has no backend history for these messages;
              // displaying them there would imply the agent can see that context.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/561
              rebuilt.loadDisplayMessages(replacement.recoveryMessages);
            }
            rebuilt.restoreChatStates(replacement.chatStates);
            if (replacement.detached) this.detachedSessionIds.add(rebuilt.internalId);
            if (replacement.internalId === activeSessionId) reselectId = rebuilt.internalId;
          }
        }
      }
    } finally {
      this.restartingBackends.delete(backendId);
      for (const id of retainedChatInputIds) this.retainedChatInputIds.delete(id);
      // Only the restart that cleared the selection restores it, and only if nothing was selected since; a failed rebuild falls back to a neighbor so the tabs stay visible.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/877
      if (selectionCleared && this.activeSessionId === null) {
        const scope = this.activeProjectId;
        const next =
          reselectId ??
          pickScopeNeighbor(
            this.getSessionIdsForScope(scope),
            0,
            this.lastActiveByScope.get(scope)
          );
        if (next) this.setActiveSession(next);
      }
      this.notify();
    }
    const queued = this.pendingBackendRestarts.get(backendId);
    if (queued !== undefined && !this.disposed) {
      this.pendingBackendRestarts.delete(backendId);
      if (!queued.immediate && this.hasBusySession(backendId)) {
        this.pendingBackendRestarts.set(backendId, queued);
        return;
      }
      try {
        await this.restartBackendNow(backendId, queued.reason, queued.immediate);
      } catch (err) {
        this.setLastError(err2String(err));
        logError(`[AgentMode] queued ${backendId} backend restart failed`, err);
        this.notify();
      }
    }
  }
}
