import { ChatQuoteCommentForm, ChatQuotePopoverContent } from "@/agentMode/ui/ChatQuotePopover";
import {
  NoteSelectionActions,
  type NoteSelectionActionsProps,
} from "@/noteQuotes/ui/NoteSelectionActions";
import type { QuoteContext } from "@/types/message";
import React from "react";
import type { Root } from "react-dom/client";

interface OverNoteOptions {
  anchor: () => DOMRect;
  mount: (host: HTMLElement) => Root;
}

type HideThen = <Args extends unknown[]>(
  action: (...args: Args) => void
) => (...args: Args) => void;

function showOverNote(
  noteEl: HTMLElement,
  { anchor, mount }: OverNoteOptions,
  closeOnTyping: boolean,
  content: (thenHide: HideThen) => React.ReactNode
): () => void {
  const doc = noteEl.ownerDocument;
  const host = doc.body.createDiv();
  const root = mount(host);
  const hide = () => {
    if (!host.isConnected) return;
    doc.removeEventListener("keydown", hide, true);
    noteEl.removeEventListener("scroll", hide, true);
    root.unmount();
    host.remove();
  };
  // Typing or scrolling the note moves the selected text away from the popover pinned above it; a streaming chat scrolling beside it does not. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
  if (closeOnTyping) doc.addEventListener("keydown", hide, true);
  noteEl.addEventListener("scroll", hide, true);
  root.render(
    // A selection ending at the start of a line puts the caret at the text column's edge, so the note view bounds the popover or half of it hangs over the ribbon. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
    <ChatQuotePopoverContent
      // Opening the chat sidebar narrows the note and moves its text, so the popover re-reads its passage's box whenever the note view changes. https://github.com/Brevilabs/obsidian-copilot-private/issues/1100
      target={{ current: { getBoundingClientRect: anchor, contextElement: noteEl } }}
      boundary={noteEl}
      onClose={hide}
    >
      {content((action) => (...args) => {
        hide();
        action(...args);
      })}
    </ChatQuotePopoverContent>
  );
  return hide;
}

interface NoteSelectionTooltipOptions extends OverNoteOptions, NoteSelectionActionsProps {}

export function showNoteSelectionTooltip(
  noteEl: HTMLElement,
  { onAdd, onQuickAsk, ...options }: NoteSelectionTooltipOptions
): () => void {
  return showOverNote(noteEl, options, true, (thenHide) => (
    <NoteSelectionActions onAdd={thenHide(onAdd)} onQuickAsk={onQuickAsk && thenHide(onQuickAsk)} />
  ));
}

interface NoteQuoteFormOptions extends OverNoteOptions {
  quote: QuoteContext;
  onSubmit: (comment?: string) => void;
  onDelete: () => void;
}

export function showNoteQuoteForm(
  noteEl: HTMLElement,
  { quote, onSubmit, onDelete, ...options }: NoteQuoteFormOptions
): () => void {
  return showOverNote(noteEl, options, false, (thenHide) => (
    <ChatQuoteCommentForm
      passage={quote.content}
      initialComment={quote.comment}
      onSubmit={thenHide(onSubmit)}
      onDelete={thenHide(onDelete)}
    />
  ));
}
