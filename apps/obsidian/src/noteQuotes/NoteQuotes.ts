import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { COMMAND_ICONS, COMMAND_IDS, COMMAND_NAMES } from "@/constants";
import { logError } from "@/logger";
import { showNoteQuoteForm, showNoteSelectionTooltip } from "@/noteQuotes/NoteSelectionTooltip";
import {
  noteSelection,
  type NoteSelection,
  watchNoteSelections,
} from "@/selection/selectionWatcher";
import { getSettings } from "@/settings/model";
import type { QuoteContext } from "@/types/message";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import type { EditorView } from "@codemirror/view";
import { Notice, type Editor, type MarkdownView, type Plugin, type WorkspaceLeaf } from "obsidian";

export interface NoteQuotesHost {
  openChatView: (active: boolean) => Promise<WorkspaceLeaf | null>;
  quickAsk: (view: MarkdownView, editor: EditorView) => void;
}

export class NoteQuotes {
  private hideOverlay?: () => void;

  constructor(
    private readonly plugin: Plugin,
    private readonly manager: AgentSessionManager,
    private readonly host: NoteQuotesHost
  ) {}

  start(): void {
    this.plugin.register(() => this.hideOverlay?.());
    watchNoteSelections(this.plugin, (selection) => {
      this.hideOverlay?.();
      // Users who select note text only to copy or format it can turn the toolbar off. https://github.com/Brevilabs/obsidian-copilot-private/issues/1105
      if (!getSettings().noteSelectionToolbar) return;
      const { quickAsk } = selection;
      this.hideOverlay = showNoteSelectionTooltip(selection.view.containerEl, {
        anchor: selection.anchor,
        mount: (host) => createPluginRoot(host, this.plugin.app),
        onAdd: () => this.addSelection(selection),
        onQuickAsk: quickAsk ? () => this.host.quickAsk(quickAsk.view, quickAsk.editor) : undefined,
      });
    });
    const id = COMMAND_IDS.ADD_SELECTION_TO_CHAT_CONTEXT;
    this.plugin.addCommand({
      id,
      name: COMMAND_NAMES[id],
      icon: COMMAND_ICONS[id],
      editorCheckCallback: (checking, editor) => {
        const add = this.addToChatAction(editor);
        if (add && !checking) add();
        return !!add;
      },
    });
  }

  // With the note selection toolbar off, the right-click menu and the palette command are the ways to add a note passage. https://github.com/Brevilabs/obsidian-copilot-private/issues/1105
  addToChatAction(editor: Editor): (() => void) | undefined {
    const selection = editor.cm ? noteSelection(this.plugin.app, editor.cm.contentDOM) : null;
    return selection ? () => this.addSelection(selection) : undefined;
  }

  private addSelection(selection: NoteSelection): void {
    selection.clear();
    const added = this.addQuotes(selection.quotes);
    // The comment opens over the passage it is about; at the chat's badge it felt disconnected from the note. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    this.openForm(
      selection.view.containerEl,
      selection.anchor,
      selection.quotes[selection.quotes.length - 1],
      added
    );
  }

  highlightSource() {
    return {
      // Add to chat pins to the active chat, so its draft holds the quotes the note shows. https://github.com/Brevilabs/obsidian-copilot-private/issues/1101
      quotes: () => {
        const chat = this.manager.getActiveSession();
        return chat ? this.manager.drafts.get(chat.chatInputId)?.quotes : undefined;
      },
      subscribe: (listener: () => void) => {
        const unsubscribeChats = this.manager.subscribe(listener);
        const unsubscribeDrafts = this.manager.drafts.subscribe(listener);
        return () => {
          unsubscribeChats();
          unsubscribeDrafts();
        };
      },
      open: (quote: QuoteContext, noteEl: HTMLElement, anchor: () => DOMRect) =>
        this.openForm(noteEl, anchor, quote, Promise.resolve()),
    };
  }

  private openForm(
    noteEl: HTMLElement,
    anchor: () => DOMRect,
    quote: QuoteContext,
    ready: Promise<void>
  ): void {
    const edit = (change: (quote: QuoteContext) => QuoteContext | null) =>
      void ready.then(() => this.manager.editQuote(quote.id, change));
    this.hideOverlay?.();
    this.hideOverlay = showNoteQuoteForm(noteEl, {
      anchor,
      mount: (host) => createPluginRoot(host, this.plugin.app),
      quote,
      onSubmit: (comment) => edit((current) => ({ ...current, comment })),
      onDelete: () => edit(() => null),
    });
  }

  private async addQuotes(quotes: readonly QuoteContext[]): Promise<void> {
    try {
      // Activating the chat would move focus into it, and the composer would take it from the comment form open over the note once it mounts. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
      const leaf = await this.host.openChatView(false);
      if (!leaf) return;
      // A chat newly opened in a collapsed sidebar stays hidden, so the added quote would land out of sight. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
      this.plugin.app.workspace.revealLeaf(leaf);
      await this.manager.addQuotesToActiveChat(quotes);
    } catch (error) {
      logError("Failed to add a selection to Agent Chat.", error);
      new Notice("Could not add the selection to the chat. Check the Copilot log.");
    }
  }
}
