import type { PromptContent } from "@/agentMode/session/types";
import { getSettings } from "@/settings/model";
import type { MessageContext, QuoteContext, SelectedTextContext } from "@/types/message";
import { TFile, type App, type EventRef, type TAbstractFile } from "obsidian";

export interface QueuedAgentMessage {
  id: string;
  text: string;
  rawInput: string;
  context?: MessageContext;
  promptContent?: PromptContent[];
}

export interface AgentInputDraft {
  input: string;
  images: File[];
  contextNotes: TFile[];
  contextFolders: string[];
  quotes: QuoteContext[];
  includeActiveNote: boolean;
  includeActiveWebTab: boolean;
  loading: boolean;
  queue: QueuedAgentMessage[];
}

export class AgentInputDraftStore {
  private readonly drafts = new Map<string, AgentInputDraft>();
  private readonly listeners = new Set<() => void>();
  private readonly renameRef: EventRef;

  constructor(
    private readonly app: App,
    private readonly isLive: (chatInputId: string) => boolean
  ) {
    // A pinned note quote follows its note, so the prompt never names a path that no longer exists. https://github.com/Brevilabs/obsidian-copilot-private/issues/1099
    this.renameRef = app.vault.on("rename", (file, oldPath) => this.renameNote(file, oldPath));
  }

  get(chatInputId: string): AgentInputDraft | undefined {
    return this.drafts.get(chatInputId);
  }

  update(chatInputId: string, updater: (draft: AgentInputDraft) => AgentInputDraft): void {
    if (!this.isLive(chatInputId)) return;
    const current = this.drafts.get(chatInputId) ?? createDraft();
    const next = updater(current);
    if (next === current) return;
    this.drafts.set(chatInputId, next);
    this.emit();
  }

  addContextNote(chatInputId: string, note: TFile): void {
    const activePath = this.app.workspace.getActiveFile()?.path;
    this.update(chatInputId, (draft) => {
      const hasNote = draft.contextNotes.some((existing) => existing.path === note.path);
      // The active note already has a dynamic badge. Keep only the fixed
      // attachment so it stays with this draft when the editor changes notes.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/579
      const includeActiveNote = draft.includeActiveNote && note.path !== activePath;
      if (hasNote && includeActiveNote === draft.includeActiveNote) return draft;
      return {
        ...draft,
        contextNotes: hasNote ? draft.contextNotes : [...draft.contextNotes, note],
        includeActiveNote,
      };
    });
  }

  prune(): void {
    for (const chatInputId of this.drafts.keys()) {
      if (!this.isLive(chatInputId)) this.drafts.delete(chatInputId);
    }
  }

  dispose(): void {
    this.app.vault.offref(this.renameRef);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private renameNote(file: TAbstractFile, oldPath: string): void {
    if (!(file instanceof TFile)) return;
    const moved = (ctx: SelectedTextContext) =>
      ctx.sourceType === "note" && ctx.notePath === oldPath;
    const follow = <T extends SelectedTextContext>(contexts: T[]): T[] =>
      contexts.some(moved)
        ? contexts.map((ctx) =>
            moved(ctx) ? { ...ctx, notePath: file.path, noteTitle: file.basename } : ctx
          )
        : contexts;
    for (const chatInputId of this.drafts.keys()) {
      this.update(chatInputId, (draft) => {
        const quotes = follow(draft.quotes);
        // A message held in the send queue keeps its quotes in its context until it sends or Stop restores it. https://github.com/Brevilabs/obsidian-copilot-private/issues/1099
        const queue = draft.queue.map((item) => {
          const selected = item.context?.selectedTextContexts;
          if (!item.context || !selected) return item;
          const selectedTextContexts = follow(selected);
          return selectedTextContexts === selected
            ? item
            : { ...item, context: { ...item.context, selectedTextContexts } };
        });
        const queueMoved = queue.some((item, index) => item !== draft.queue[index]);
        if (quotes === draft.quotes && !queueMoved) return draft;
        return { ...draft, quotes, queue: queueMoved ? queue : draft.queue };
      });
    }
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

const createDraft = (): AgentInputDraft => ({
  input: "",
  images: [],
  contextNotes: [],
  contextFolders: [],
  quotes: [],
  includeActiveNote: getSettings().autoAttachActiveNote,
  includeActiveWebTab: true,
  loading: false,
  queue: [],
});
