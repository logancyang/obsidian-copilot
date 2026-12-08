import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { logError } from "@/logger";
import { showNoteQuoteForm, showNoteSelectionTooltip } from "@/noteQuotes/NoteSelectionTooltip";
import { clearSelection } from "@/selection/selectionStore";
import { type NoteSelection, watchNoteSelections } from "@/selection/selectionWatcher";
import type { QuoteContext } from "@/types/message";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import type { EditorView } from "@codemirror/view";
import { Notice, type MarkdownView, type Plugin, type WorkspaceLeaf } from "obsidian";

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
      const { view, quickAskEditor } = selection;
      this.hideOverlay = showNoteSelectionTooltip(view.containerEl, {
        anchor: selection.anchor,
        mount: (host) => createPluginRoot(host, this.plugin.app),
        onAdd: () => this.addSelection(selection),
        onQuickAsk: quickAskEditor ? () => this.host.quickAsk(view, quickAskEditor) : undefined,
      });
    });
  }

  private addSelection(selection: NoteSelection): void {
    selection.clear();
    // The quote replaces the excerpt auto-attached from the same selection, which would send the passage twice. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    clearSelection();
    const added = this.addQuotes(selection.quotes);
    const newest = selection.quotes[selection.quotes.length - 1];
    const editNewest = (edit: (quote: QuoteContext) => QuoteContext | null) =>
      void added.then(() => this.manager.editQuote(newest.id, edit));
    // The comment opens over the passage it is about; at the chat's badge it felt disconnected from the note. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    this.hideOverlay = showNoteQuoteForm(selection.view.containerEl, {
      anchor: selection.anchor,
      mount: (host) => createPluginRoot(host, this.plugin.app),
      quote: newest,
      onSubmit: (comment) => editNewest((quote) => ({ ...quote, comment })),
      onDelete: () => editNewest(() => null),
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
