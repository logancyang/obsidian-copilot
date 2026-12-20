import type { TAbstractFile } from "obsidian";
import {
  CHAT_IMAGE_EMBED,
  prepareChatImagesForSave,
  stripChatImageReceipts,
  updateChatTranscript,
} from "@/utils/chatImagePersistence";
import { toolsUsedLines } from "@/agentMode/session/conversationHistory";
import { AGENT_CHAT_MODE, AI_SENDER, COPILOT_CONVERSATION_TAG, USER_SENDER } from "@/constants";
import { logError, logInfo, logWarn } from "@/logger";
import { getSettings } from "@/settings/model";
import { getEffectiveConversationsFolder } from "@/settings/copilotFolder";
import {
  FormattedDateTime,
  isQuoteContext,
  type MessageContext,
  type QuoteContext,
} from "@/types/message";
import { basename } from "@/utils/pathUtils";
import {
  ensureFolderExists,
  formatDateTime,
  getUtf8ByteLength,
  truncateToByteLimit,
} from "@/utils";
import {
  isFileAlreadyExistsError,
  isNameTooLongError,
  listMarkdownFiles,
  patchFrontmatter,
  trashFile,
} from "@/utils/vaultAdapterUtils";
import { formatChatNoteMessage } from "@/utils/chatHistoryUtils";
import { isRecord } from "@/utils/obsidianInternals";
import { joinPosix } from "@/utils/pathUtils";
import { getVaultBase } from "@/utils/vaultPath";
import { parseYaml, TFile, type App } from "obsidian";
import {
  coerceProjectId,
  escapeYamlString,
  type FrontmatterUpdates,
  mergeFrontmatter,
  unescapeYamlString,
} from "./agentChatYaml";
import { sanitizeModel } from "./AgentSessionIndex";
import { NO_SAVED_CHAT_STATES, type SavedChatStates } from "./chatExtension";
import { parseTaskState, sidecarPathFor, type PersistedTaskState } from "./taskPersistence";
import type { MemorySave } from "@/agents/memorySaves";
import { restoreAgentMentions } from "@/agents/agentMentions";
import { GLOBAL_SCOPE } from "./scope";
import type { AgentChatMessage, BackendId, ChatReply, ModelSelection, SessionUsage } from "./types";
import { summarizeLastMessage } from "./chatReply";

const SAFE_FILENAME_BYTE_LIMIT = 100;
const AGENT_FILENAME_PREFIX = "agent__";
// Tool cards are not saved, so each reply keeps the tools it used in a hidden JSON line that a reopened chat sends the agent as history; escaping ">" keeps any value from closing the comment.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/906
const MESSAGE_DATA_LINE = /(?:^|\r?\n)<!-- copilot-message ([^>\r\n]*) -->$/;
// A message line that starts like a sender label would split the message when its note is read back, so saving puts a backslash before the colon (Markdown still shows ":") and loading takes it off.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/927
const LABEL_LINE = /^(\*\*(?:user|ai)\*\*)(\\*): /gm;
const ESCAPED_LABEL_LINE = /^(\*\*(?:user|ai)\*\*)\\(\\*): /gm;

interface SavedMessageData {
  tools?: readonly string[];
  // A reopened or continued chat gets its attached context back only from the note; JSON keeps paths holding ", " or " | " whole.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/920
  notes?: string[];
  folders?: string[];
  webTabs?: { url: string; title?: string }[];
  teammates?: string[];
  // A message made of quotes and comments says nothing without them, so they are saved unlike other selections.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1045
  quotes?: {
    content: string;
    comment?: string;
    notePath?: string;
    startLine?: number;
    endLine?: number;
  }[];
  // A custom agent's save lines come back with the chat only from its note; a build without custom agents ignores the key and shows the reply as ordinary text.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/942
  memorySaves?: unknown;
  // Each @-mentioned agent's run comes back with the chat only from its note; master and a build without custom agents ignore the key.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/944
  teammateMentions?: unknown;
  // A card the user can still act on comes back with the chat only from its note, kept on the last message; master and a build without the card's feature ignore the key.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/941
  chatStates?: SavedChatStates;
}

// A note saves a run's teammate as teammate and a save's as teammateName, while the code still names them agent and agentName.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1000
function renameField(saved: unknown, from: string, to: string): unknown {
  if (!Array.isArray(saved)) return saved;
  return saved.map((entry: unknown) =>
    isRecord(entry)
      ? Object.fromEntries(
          Object.entries(entry).map(([key, value]) => [key === from ? to : key, value])
        )
      : entry
  );
}

function loadedMemorySaves(saved: unknown): MemorySave[] {
  if (!Array.isArray(saved)) return [];
  return saved.filter((entry: unknown): entry is MemorySave => {
    const save = entry as Partial<Record<keyof MemorySave, unknown>> | null;
    return (
      typeof save?.rule === "string" &&
      typeof save.agentName === "string" &&
      typeof save.memoryPath === "string"
    );
  });
}

function readMessageData(json: string): SavedMessageData {
  try {
    return (JSON.parse(json) ?? {}) as SavedMessageData;
  } catch {
    return {};
  }
}

function savedContext(context: MessageContext | undefined): SavedMessageData {
  const saved: SavedMessageData = {};
  if (context?.notes?.length) saved.notes = context.notes.map((note) => note.path);
  if (context?.folders?.length) saved.folders = context.folders;
  if (context?.agents?.length) saved.teammates = context.agents;
  if (context?.webTabs?.length)
    saved.webTabs = context.webTabs.map(({ url, title }) => ({ url, title }));
  const quotes = (context?.selectedTextContexts ?? []).filter(isQuoteContext);
  if (quotes.length > 0)
    saved.quotes = quotes.map((quote) =>
      quote.sourceType === "note"
        ? {
            content: quote.content,
            comment: quote.comment,
            notePath: quote.notePath,
            startLine: quote.startLine,
            endLine: quote.endLine,
          }
        : { content: quote.content, comment: quote.comment }
    );
  return saved;
}

function loadedContext(saved: SavedMessageData, app: App): MessageContext | undefined {
  const notes = (Array.isArray(saved.notes) ? saved.notes : []).flatMap((path) => {
    const file = typeof path === "string" ? app.vault.getAbstractFileByPath(path) : null;
    return file instanceof TFile ? [file] : [];
  });
  const webTabs = (Array.isArray(saved.webTabs) ? saved.webTabs : []).filter(
    (tab) => typeof tab?.url === "string"
  );
  const folders = (Array.isArray(saved.folders) ? saved.folders : []).filter(
    (path) => typeof path === "string"
  );
  const agents = (Array.isArray(saved.teammates) ? saved.teammates : []).filter(
    (name) => typeof name === "string"
  );
  const quotes = (Array.isArray(saved.quotes) ? saved.quotes : []).flatMap(
    (quote, index): QuoteContext[] => {
      if (typeof quote?.content !== "string") return [];
      const shared = {
        id: `saved-quote-${index}`,
        content: quote.content,
        ...(typeof quote.comment === "string" ? { comment: quote.comment } : {}),
      };
      if (typeof quote.notePath !== "string") return [{ ...shared, sourceType: "chat" }];
      return [
        {
          ...shared,
          sourceType: "note",
          quoted: true,
          notePath: quote.notePath,
          noteTitle: basename(quote.notePath).replace(/\.[^.]*$/, ""),
          startLine: typeof quote.startLine === "number" ? quote.startLine : 0,
          endLine: typeof quote.endLine === "number" ? quote.endLine : 0,
        },
      ];
    }
  );
  if (
    notes.length === 0 &&
    webTabs.length === 0 &&
    folders.length === 0 &&
    agents.length === 0 &&
    quotes.length === 0
  )
    return undefined;
  return {
    notes,
    urls: [],
    ...(folders.length > 0 ? { folders } : {}),
    ...(webTabs.length > 0 ? { webTabs } : {}),
    ...(agents.length > 0 ? { agents } : {}),
    ...(quotes.length > 0 ? { selectedTextContexts: quotes } : {}),
  };
}

function parseLinkableEpoch(raw: string | undefined): number | undefined {
  const epoch = Number(raw);
  return Number.isSafeInteger(epoch) && epoch > 0 ? epoch : undefined;
}

function parseModelJson(raw: string | undefined): ModelSelection | undefined {
  try {
    return sanitizeModel(JSON.parse(raw ?? "null"));
  } catch {
    return undefined;
  }
}

function parseContinuedFrom(raw: string | undefined): string[] | undefined {
  try {
    const notes: unknown = JSON.parse(raw ?? "null");
    return Array.isArray(notes) && notes.every((n) => typeof n === "string") ? notes : undefined;
  } catch {
    return undefined;
  }
}

// A chat note is the user's file: a hand edit or the Properties panel can leave teammate as a list, a number, null or broken YAML, and the chat still opens.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/937
function parseAgentSlug(yaml: string): string | undefined {
  try {
    const agent: unknown = (parseYaml(yaml) as { teammate?: unknown } | null)?.teammate;
    return typeof agent === "string" ? agent.trim() || undefined : undefined;
  } catch {
    return undefined;
  }
}

function parseUsageJson(raw: unknown): SessionUsage | undefined {
  if (typeof raw !== "string" || raw.trim().length === 0) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as SessionUsage).usedTokens === "number" &&
      typeof (parsed as SessionUsage).updatedAt === "number"
    ) {
      return parsed as SessionUsage;
    }
  } catch {
    return undefined;
  }
}

// The outcome of reading a task sidecar: state is null unless a snapshot parsed. readFailed
// marks an I/O failure and rejected marks a file that exists but whose snapshot this version
// refused (malformed, oversized, or a future version). Only a missing or parsed file may
// justify treating the chat as having no task cards; both marks say the file stays until a
// write makes it this version's own.
// https://github.com/logancyang/obsidian-copilot/issues/5067
export interface TaskSidecarRead {
  state: PersistedTaskState | null;
  readFailed: boolean;
  rejected?: boolean;
}

export interface LoadedAgentChat {
  messages: AgentChatMessage[];
  backendId: BackendId;
  label?: string;
  sessionId?: string;
  projectId: string;
  usage?: SessionUsage;
  model?: ModelSelection;
  carriedMessages?: number;
  continuedFrom?: string[];
  agent?: string;
  chatStates?: SavedChatStates;
  // Task-card snapshot read from the chat's sidecar, or null when the chat ran no subagents,
  // the sidecar is absent, or this version refused the snapshot.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  taskState?: PersistedTaskState | null;
  // True when reading the sidecar failed with an I/O error, so taskState says nothing about
  // the file. True when the sidecar exists but this version refused its snapshot (malformed,
  // oversized, or a future version), so the file may still hold data another version can read.
  // Absent or parsed sidecars leave both false.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  taskReadFailed?: boolean;
  taskSidecarRejected?: boolean;
}

export class AgentChatPersistenceManager {
  private readonly loadedTranscripts = new Map<TAbstractFile | string, string>();
  private readonly previews = new WeakMap<TFile, { mtime: number; preview: Promise<ChatReply> }>();

  constructor(private readonly app: App) {}

  private async updateTranscript(path: string, render: (current: string) => string): Promise<void> {
    const key = this.app.vault.getAbstractFileByPath(path) ?? path;
    const baseline = await updateChatTranscript(
      this.app,
      path,
      render,
      this.loadedTranscripts.get(key)
    );
    this.loadedTranscripts.set(key, baseline);
  }

  async saveSession(
    messages: AgentChatMessage[],
    backendId: BackendId,
    options?: {
      label?: string | null;
      model?: ModelSelection;
      existingPath?: string;
      sessionId?: string | null;
      projectId?: string;
      usage?: SessionUsage;
      carriedMessages?: number;
      continuedFrom?: readonly string[];
      agent?: string | null;
      chatStates?: SavedChatStates;
      lastReplyAt?: number;
    }
  ): Promise<{ path: string } | null> {
    if (messages.length === 0) return null;

    try {
      const firstMessageEpoch = messages[0].timestamp?.epoch ?? Date.now();

      const conversationsFolder = getEffectiveConversationsFolder();

      await ensureFolderExists(this.app.vault, conversationsFolder);

      const existingFile = options?.existingPath
        ? this.resolveExistingFile(options.existingPath)
        : null;

      const preferredFileName = existingFile
        ? existingFile.path
        : await this.unclaimedNotePath(
            this.generateFileName(messages, firstMessageEpoch, conversationsFolder),
            options?.existingPath
          );

      const preparedMessages = await prepareChatImagesForSave(
        this.app,
        messages,
        conversationsFolder,
        (await this.app.vault.adapter.exists(preferredFileName))
          ? await this.app.vault.adapter.read(preferredFileName)
          : "",
        preferredFileName
      );
      const chatContent = this.formatChatContent(preparedMessages, options?.chatStates);

      const updates = this.frontmatterUpdates({
        firstMessageEpoch,
        backendId,
        label: options?.label,
        model: options?.model,
        sessionId: options?.sessionId,
        projectId: options?.projectId,
        usage: options?.usage,
        carriedMessages: options?.carriedMessages,
        continuedFrom: options?.continuedFrom,
        agent: options?.agent,
        lastReplyAt: options?.lastReplyAt,
      });
      // A chat link finds its note by exact epoch, and a resumed Claude transcript starts at a later time than the note.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/744
      const renderNote = (current: string) => {
        const existingEpoch = parseLinkableEpoch(this.splitFrontmatter(current).frontmatter.epoch);
        const owned = existingEpoch ? updates.filter(([key]) => key !== "epoch") : updates;
        return `${mergeFrontmatter(current, owned)}\n\n${chatContent}`;
      };
      // Autosave rewrites only the keys it owns, from the note as it is at write time, so renames, pins, and user properties survive; a new chat colliding with another note's name must not inherit its session.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/698
      const rewriteNote = (path: string) =>
        this.updateTranscript(path, (current) =>
          renderNote(path === options?.existingPath ? current : "")
        );

      if (existingFile) {
        await rewriteNote(existingFile.path);
        return { path: existingFile.path };
      }

      try {
        const created = await this.app.vault.create(preferredFileName, renderNote(""));
        return { path: created.path };
      } catch (err) {
        if (isFileAlreadyExistsError(err) && preferredFileName === options?.existingPath) {
          await rewriteNote(preferredFileName);
          return { path: preferredFileName };
        }
        if (isNameTooLongError(err)) {
          logWarn("[AgentChatPersistenceManager] Filename too long, falling back to minimal name");
          const fallback = `${conversationsFolder}/${AGENT_FILENAME_PREFIX}chat-${firstMessageEpoch}.md`;
          try {
            const created = await this.app.vault.create(fallback, renderNote(""));
            return { path: created.path };
          } catch (fallbackErr) {
            if (isFileAlreadyExistsError(fallbackErr)) {
              await rewriteNote(fallback);
              return { path: fallback };
            }
            throw fallbackErr;
          }
        }
        throw err;
      }
    } catch (error) {
      logError("[AgentChatPersistenceManager] Error saving session:", error);
      return null;
    }
  }

  // A note from another device can have a newer message than the index. Previewing it must not reset the open chat's save baseline.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  getLastMessage(file: TFile): Promise<ChatReply> {
    const { mtime } = file.stat;
    const cached = this.previews.get(file);
    if (cached?.mtime === mtime) return cached.preview;
    const preview = this.app.vault.cachedRead(file).then((content) => {
      const { body } = this.splitFrontmatter(content);
      return summarizeLastMessage(this.parseChatBody(body).messages, (linkpath) =>
        this.app.metadataCache.getFirstLinkpathDest(linkpath, "")
      );
    });
    this.previews.set(file, { mtime, preview });
    void preview.catch(() => {
      if (this.previews.get(file)?.preview === preview) this.previews.delete(file);
    });
    return preview;
  }

  async loadFile(file: TFile): Promise<LoadedAgentChat> {
    const content = await this.app.vault.read(file);
    const key = this.app.vault.getAbstractFileByPath(file.path) ?? file.path;
    this.loadedTranscripts.set(key, content);
    const { frontmatter, yaml, body } = this.splitFrontmatter(content);
    const backendId = (frontmatter.backendId ?? "").trim();
    if (!backendId) {
      throw new Error(`Missing backendId in agent chat frontmatter: ${file.path}`);
    }
    // A chat has one title, in topic; notes saved before kept the agent's title only in agentLabel.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/815
    const label = frontmatter.topic?.trim() || frontmatter.agentLabel?.trim() || undefined;
    const sessionId = frontmatter.sessionId?.trim() || undefined;
    const projectId = frontmatter.projectId?.trim() || GLOBAL_SCOPE;
    const usage = parseUsageJson(frontmatter.usage);
    const model = parseModelJson(frontmatter.model);
    const carriedMessages = Number(frontmatter.carriedMessages) || undefined;
    const continuedFrom = parseContinuedFrom(frontmatter.continuedFrom);
    const agent = parseAgentSlug(yaml);
    const { messages, chatStates } = this.parseChatBody(
      body,
      // A continued chat's epoch is the time it was continued, and its first message's time and day label must show when it was sent.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/971
      continuedFrom ? undefined : parseLinkableEpoch(frontmatter.epoch)
    );

    const taskRead = await this.readTaskSidecar(file.path);
    logInfo(
      `[AgentChatPersistenceManager] Loaded ${messages.length} messages from ${file.path} (backend=${backendId}, sessionId=${sessionId ?? "none"}, projectId=${projectId})`
    );
    return {
      messages,
      backendId,
      label,
      sessionId,
      projectId,
      usage,
      model,
      carriedMessages,
      continuedFrom,
      agent,
      chatStates,
      taskState: taskRead.state,
      taskReadFailed: taskRead.readFailed,
      taskSidecarRejected: taskRead.rejected === true,
    };
  }

  // The task-card sidecar sits beside the note it belongs to. It is a user file like the note,
  // so reads are defensive: a missing sidecar degrades to "no task cards" (today's behaviour),
  // and an existing file whose snapshot this version refuses is reported through rejected. An
  // I/O failure is reported through readFailed: "no usable snapshot", "the snapshot could not
  // be checked", and "the snapshot exists but is not this version's to read" are different
  // facts, and only the first may justify concluding the chat has no task cards.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  async readTaskSidecar(notePath: string): Promise<TaskSidecarRead> {
    const sidecarPath = sidecarPathFor(notePath);
    try {
      if (!(await this.app.vault.adapter.exists(sidecarPath)))
        return { state: null, readFailed: false };
      const parsed = parseTaskState(await this.app.vault.adapter.read(sidecarPath));
      return parsed === null
        ? { state: null, readFailed: false, rejected: true }
        : { state: parsed, readFailed: false };
    } catch (err) {
      logWarn(`[AgentChatPersistenceManager] could not read the task sidecar for ${notePath}`, err);
      return { state: null, readFailed: true };
    }
  }

  // Takes the already-serialized snapshot: the save chain serializes synchronously at capture
  // time so a backend event landing during the note write cannot mutate what gets recorded.
  // Returns whether the write landed, so the caller can retry a failed one.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  async writeTaskSidecar(notePath: string, json: string): Promise<boolean> {
    const sidecarPath = sidecarPathFor(notePath);
    try {
      await this.app.vault.adapter.write(sidecarPath, json);
      return true;
    } catch (err) {
      logWarn(
        `[AgentChatPersistenceManager] could not write the task sidecar for ${notePath}`,
        err
      );
      return false;
    }
  }

  async deleteTaskSidecar(notePath: string): Promise<boolean> {
    const sidecarPath = sidecarPathFor(notePath);
    try {
      if (await this.app.vault.adapter.exists(sidecarPath)) {
        await this.app.vault.adapter.remove(sidecarPath);
      }
      return true;
    } catch (err) {
      logWarn(
        `[AgentChatPersistenceManager] could not remove the task sidecar for ${notePath}`,
        err
      );
      return false;
    }
  }

  // History deletion trashes the note so the user can restore it; the sidecar follows the
  // same recoverable policy, or restoring a note from the trash leaves its transcript
  // permanently gone. A sidecar replace trashes the prior file first for the same reason: an
  // unread or refused snapshot stays recoverable while the new capture lands.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  async trashTaskSidecar(notePath: string): Promise<boolean> {
    const sidecarPath = sidecarPathFor(notePath);
    try {
      const file = this.app.vault.getAbstractFileByPath(sidecarPath);
      if (file) await trashFile(this.app, file);
      return true;
    } catch (err) {
      logWarn(
        `[AgentChatPersistenceManager] could not trash the task sidecar for ${notePath}`,
        err
      );
      return false;
    }
  }

  async getAgentChatHistoryFiles(): Promise<TFile[]> {
    const files = listMarkdownFiles(this.app, getEffectiveConversationsFolder());
    return files.filter((file) => file.basename.startsWith(AGENT_FILENAME_PREFIX));
  }

  async updateTopic(fileId: string, newTopic: string): Promise<void> {
    const topic = newTopic.trim();
    const file = this.resolveExistingFile(fileId);
    if (!file) return;
    // Recent Chats reloads as soon as the rename resolves, and showed the old title while
    // Obsidian was still re-reading the note. https://github.com/logancyang/obsidian-copilot/issues/3555
    await this.patchAndAwaitCache(file, { topic }, (frontmatter) => frontmatter?.topic === topic);
  }

  private async patchAndAwaitCache(
    file: TFile,
    updates: Record<string, string | number | null>,
    isCached: (frontmatter: Record<string, unknown> | undefined) => boolean
  ): Promise<void> {
    const { metadataCache } = this.app;
    let markReread!: () => void;
    const reread = new Promise<void>((resolve) => (markReread = resolve));
    const ref = metadataCache.on("changed", (changed) => {
      if (changed.path === file.path) markReread();
    });
    try {
      await patchFrontmatter(this.app, file.path, updates);
      if (!isCached(metadataCache.getFileCache(file)?.frontmatter)) await reread;
    } finally {
      metadataCache.offref(ref);
    }
  }

  async setPinnedAt(fileId: string, pinnedAt: number | null): Promise<void> {
    await this.patchExistingNote(fileId, { pinnedAt });
  }

  async setArchivedAt(fileId: string, archivedAt: number | null): Promise<void> {
    await this.patchExistingNote(fileId, { archivedAt });
  }

  async setAgent(fileId: string, backendId: BackendId, model?: ModelSelection): Promise<void> {
    await patchFrontmatter(this.app, fileId, {
      backendId,
      ...(model ? { model: JSON.stringify(model) } : {}),
    });
  }

  private async patchExistingNote(
    fileId: string,
    updates: Record<string, number | null>
  ): Promise<void> {
    // A row whose note was moved or deleted must fail a pin or archive instead of showing a flag that was never written.
    // https://github.com/logancyang/obsidian-copilot/issues/3195
    const file = this.app.vault.getAbstractFileByPath(fileId);
    if (!(file instanceof TFile)) {
      throw new Error(`Chat note not found: ${fileId}`);
    }
    // Chat history reads the flag from Obsidian's cache when it has one, so a chat list reloading right after an
    // archive would still show the chat until Obsidian re-reads the note.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1062
    await this.patchAndAwaitCache(
      file,
      updates,
      (frontmatter) =>
        !frontmatter ||
        Object.entries(updates).every(([key, value]) => frontmatter[key] === (value ?? undefined))
    );
  }

  async deleteFile(fileId: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(fileId);
    if (!file) throw new Error("Chat file not found.");
    await trashFile(this.app, file);
  }

  // A note name can repeat across chats, as with a name format without the time or a continued chat's unchanged first message, and a chat saved under a taken name would replace the other chat's note.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
  private async unclaimedNotePath(path: string, ownPath?: string): Promise<string> {
    const stem = path.slice(0, -".md".length);
    let candidate = path;
    for (
      let n = 1;
      candidate !== ownPath && (await this.app.vault.adapter.exists(candidate));
      n++
    ) {
      candidate = `${stem} ${n}.md`;
    }
    return candidate;
  }

  private resolveExistingFile(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
  }

  private formatChatContent(
    messages: AgentChatMessage[],
    chatStates: SavedChatStates = NO_SAVED_CHAT_STATES
  ): string {
    return messages
      .map((m, index) => {
        const ts = m.timestamp ? m.timestamp.display : "Unknown time";
        const body = m.message;
        const tools = toolsUsedLines(m, getVaultBase(this.app));
        const data: SavedMessageData = {
          ...(tools.length > 0 ? { tools } : {}),
          ...savedContext(m.context),
          ...(m.memorySaves?.length
            ? { memorySaves: renameField(m.memorySaves, "agentName", "teammateName") }
            : {}),
          ...(m.agentMentions?.length
            ? { teammateMentions: renameField(m.agentMentions, "agent", "teammate") }
            : {}),
          ...(index === messages.length - 1 && Object.keys(chatStates).length > 0
            ? { chatStates }
            : {}),
        };
        // A message ending in a literal hidden line gets an empty one after it, so loading keeps that text.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/906
        const dataLine =
          Object.keys(data).length > 0 || MESSAGE_DATA_LINE.test(body.trim())
            ? `\n<!-- copilot-message ${JSON.stringify(data).replace(/>/g, "\\u003e")} -->`
            : "";
        return `${formatChatNoteMessage(m.sender, body.replace(LABEL_LINE, "$1\\$2: "))}${dataLine}\n[Timestamp: ${ts}]`;
      })
      .join("\n\n");
  }

  private parseChatBody(
    body: string,
    conversationEpoch?: number
  ): { messages: AgentChatMessage[]; chatStates?: SavedChatStates } {
    const messages: AgentChatMessage[] = [];
    let chatStates: SavedChatStates | undefined;
    const pattern = /\*\*(user|ai)\*\*: ([\s\S]*?)(?=(?:\n\*\*(?:user|ai)\*\*: )|$)/g;

    let match: RegExpExecArray | null;
    while ((match = pattern.exec(body)) !== null) {
      const sender = match[1] === "user" ? USER_SENDER : AI_SENDER;
      const fullContent = match[2].trim();

      const lines = fullContent.split("\n");
      let endIndex = lines.length;
      let timestampStr = "Unknown time";

      if (lines[endIndex - 1]?.startsWith("[Timestamp: ")) {
        const tsMatch = lines[endIndex - 1].match(/\[Timestamp: (.*?)\]/);
        if (tsMatch) {
          timestampStr = tsMatch[1];
          endIndex--;
        }
      }

      const savedText = lines.slice(0, endIndex).join("\n").trim();
      const dataLine = MESSAGE_DATA_LINE.exec(savedText);
      const messageText = dataLine ? savedText.slice(0, dataLine.index).trim() : savedText;
      const data = dataLine ? readMessageData(dataLine[1]) : {};
      const tools = Array.isArray(data.tools)
        ? data.tools.filter((tool) => typeof tool === "string")
        : [];
      const context = loadedContext(data, this.app);
      const memorySaves = loadedMemorySaves(
        renameField(data.memorySaves, "teammateName", "agentName")
      );
      const agentMentions = restoreAgentMentions(
        renameField(data.teammateMentions, "teammate", "agent")
      );
      chatStates = isRecord(data.chatStates) ? data.chatStates : undefined;

      let timestamp: FormattedDateTime | null = null;
      if (timestampStr !== "Unknown time") {
        const date = new Date(timestampStr);
        if (!isNaN(date.getTime())) {
          timestamp = {
            epoch: date.getTime(),
            display: timestampStr,
            fileName: "",
          };
        }
      }
      // Display timestamps omit milliseconds but chat links match the frontmatter epoch exactly, so keep it across reloads.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/661
      if (messages.length === 0 && conversationEpoch !== undefined) {
        timestamp = { epoch: conversationEpoch, display: timestampStr, fileName: "" };
      }

      const id = timestamp
        ? `loaded-${messages.length}-${timestamp.epoch}`
        : `loaded-${messages.length}`;
      messages.push({
        id,
        message: stripChatImageReceipts(messageText).replace(ESCAPED_LABEL_LINE, "$1$2: "),
        sender,
        isVisible: true,
        timestamp,
        ...(tools.length > 0 ? { toolsUsed: tools } : {}),
        ...(context ? { context } : {}),
        ...(memorySaves.length > 0 ? { memorySaves } : {}),
        ...(agentMentions.length > 0 ? { agentMentions } : {}),
      });
    }
    return { messages, chatStates };
  }

  private splitFrontmatter(content: string): {
    frontmatter: Record<string, string>;
    yaml: string;
    body: string;
  } {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return { frontmatter: {}, yaml: "", body: content };
    const frontmatter: Record<string, string> = {};
    for (const line of match[1].split("\n")) {
      const m = line.match(/^(\w+):\s*(.+)/);
      if (!m) continue;
      const raw = m[2].trim();
      let value: string;
      if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
        value = unescapeYamlString(raw.slice(1, -1));
      } else if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
        value = raw.slice(1, -1);
      } else {
        value = raw;
      }
      frontmatter[m[1]] = value;
    }
    return { frontmatter, yaml: match[1], body: content.slice(match[0].length).trim() };
  }

  private generateFileName(
    messages: AgentChatMessage[],
    firstMessageEpoch: number,
    folder: string
  ): string {
    const settings = getSettings();
    const formatted = formatDateTime(new Date(firstMessageEpoch));
    const timestampFileName = formatted.fileName;

    const firstUser = messages.find((m) => m.sender === USER_SENDER);
    const topicForFilename = firstUser
      ? firstUser.message
          // A chat continued from a reopened chat keeps the note's image embeds in its first message's text.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/908
          .replace(CHAT_IMAGE_EMBED, "")
          .replace(/\[\[([^\]]+)\]\]/g, "$1")
          .replace(/[{}[\]]/g, "")
          .split(/\s+/)
          .slice(0, 10)
          .join(" ")
          // eslint-disable-next-line no-control-regex -- serialized frontmatter must reject embedded control bytes
          .replace(/[\\/:*?"<>|\x00-\x1F]/g, "")
          .trim() || "Untitled Chat"
      : "Untitled Chat";

    let customFileName = settings.defaultConversationNoteName || "{$date}_{$time}__{$topic}";
    const filePrefix = AGENT_FILENAME_PREFIX;

    const extensionBytes = getUtf8ByteLength(".md");
    const filePrefixBytes = getUtf8ByteLength(filePrefix);

    const formatOverhead = customFileName
      .replace("{$topic}", "")
      .replace("{$date}", timestampFileName.split("_")[0])
      .replace("{$time}", timestampFileName.split("_")[1]);
    const formatOverheadBytes = getUtf8ByteLength(formatOverhead);

    const topicByteBudget = Math.max(
      20,
      SAFE_FILENAME_BYTE_LIMIT - extensionBytes - filePrefixBytes - formatOverheadBytes
    );

    const topicWithUnderscores = topicForFilename.replace(/\s+/g, "_");
    const truncatedTopic = truncateToByteLimit(topicWithUnderscores, topicByteBudget);

    customFileName = customFileName
      .replace("{$topic}", truncatedTopic)
      .replace("{$date}", timestampFileName.split("_")[0])
      .replace("{$time}", timestampFileName.split("_")[1]);

    const sanitizedFileName = customFileName
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/[{}[\]]/g, "_")
      // eslint-disable-next-line no-control-regex -- serialized frontmatter must reject embedded control bytes
      .replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");

    const baseNameWithPrefix = `${filePrefix}${sanitizedFileName}.md`;
    if (getUtf8ByteLength(baseNameWithPrefix) > SAFE_FILENAME_BYTE_LIMIT) {
      const availableForBasename = SAFE_FILENAME_BYTE_LIMIT - extensionBytes - filePrefixBytes;
      const truncatedBasename = truncateToByteLimit(sanitizedFileName, availableForBasename);
      return joinPosix(folder, `${filePrefix}${truncatedBasename}.md`);
    }

    return joinPosix(folder, baseNameWithPrefix);
  }

  private frontmatterUpdates(args: {
    firstMessageEpoch: number;
    backendId: BackendId;
    label?: string | null;
    model?: ModelSelection;
    sessionId?: string | null;
    projectId?: string;
    usage?: SessionUsage;
    carriedMessages?: number;
    continuedFrom?: readonly string[];
    agent?: string | null;
    lastReplyAt?: number;
  }): FrontmatterUpdates {
    const projectId = coerceProjectId(args.projectId);
    const quoted = (key: string, value: string | null | undefined) =>
      value ? `${key}: "${escapeYamlString(value)}"` : undefined;
    // A merged save keeps keys it omits, so leaving global scope must delete the stale projectId explicitly.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/698
    return [
      ["epoch", `epoch: ${args.firstMessageEpoch}`],
      ["mode", `mode: ${AGENT_CHAT_MODE}`],
      ["backendId", `backendId: ${args.backendId}`],
      ["projectId", projectId === GLOBAL_SCOPE ? null : quoted("projectId", projectId)],
      ["sessionId", quoted("sessionId", args.sessionId)],
      ["topic", quoted("topic", args.label)],
      ["teammate", quoted("teammate", args.agent)],
      ["lastReplyAt", args.lastReplyAt ? `lastReplyAt: ${args.lastReplyAt}` : undefined],
      ["model", args.model ? `model: '${JSON.stringify(args.model)}'` : undefined],
      ["usage", args.usage ? `usage: '${JSON.stringify(args.usage)}'` : undefined],
      [
        "carriedMessages",
        args.carriedMessages ? `carriedMessages: ${args.carriedMessages}` : undefined,
      ],
      [
        "continuedFrom",
        quoted("continuedFrom", args.continuedFrom && JSON.stringify(args.continuedFrom)),
      ],
      ["tags", `tags:\n  - ${COPILOT_CONVERSATION_TAG}`],
    ];
  }
}
