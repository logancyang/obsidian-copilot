import { QuotedPassage } from "@/components/chat-components/ContextBadges";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type { ChatQuoteAnchor, ChatReplyQuoteContext, QuoteContext } from "@/types/message";
import { getScrollableParent } from "@/utils/dom/scrollableParent";
import { Sparkles, TextQuote, Trash2 } from "lucide-react";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

const ACTION_CLASS = "tw-text-normal hover:tw-bg-modifier-hover";

interface ChatQuoteCommentFormProps {
  passage: string;
  initialComment?: string;
  onSubmit: (comment?: string) => void;
  onDelete: () => void;
}

export function ChatQuoteCommentForm({
  passage,
  initialComment = "",
  onSubmit,
  onDelete,
}: ChatQuoteCommentFormProps) {
  const [comment, setComment] = useState(initialComment);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  // Reopening a comment continues it, so typing lands after the existing text. https://github.com/Brevilabs/obsidian-copilot-private/issues/1099
  useLayoutEffect(() => {
    const box = boxRef.current;
    box?.setSelectionRange(box.value.length, box.value.length);
  }, []);
  const submit = () => onSubmit(comment.trim() || undefined);
  return (
    <div className="tw-flex tw-w-72 tw-max-w-full tw-flex-col tw-gap-2 tw-p-1">
      <QuotedPassage text={passage} className="tw-line-clamp-3 tw-text-xs" />
      <Textarea
        ref={boxRef}
        autoFocus
        label="Comment"
        placeholder="Add an optional comment"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        onKeyDown={(event) => {
          // Shift+Enter starts a new line and Enter during IME composition picks a candidate, so neither adds the comment. https://github.com/Brevilabs/obsidian-copilot-private/issues/1045
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          submit();
        }}
      />
      <div className="tw-flex tw-items-center tw-justify-between">
        <Button variant="ghost2" size="sm" className={ACTION_CLASS} onClick={onDelete}>
          <Trash2 className="tw-size-4" />
          Delete
        </Button>
        <Button size="sm" onClick={submit}>
          Save
        </Button>
      </div>
    </div>
  );
}

interface ChatQuoteActionsProps {
  onAdd: () => void;
  onQuickAsk?: () => void;
}

export function ChatQuoteActions({ onAdd, onQuickAsk }: ChatQuoteActionsProps) {
  return (
    <div className="tw-flex tw-items-center tw-gap-1">
      <Button variant="ghost2" size="sm" className={ACTION_CLASS} onClick={onAdd}>
        <TextQuote className="tw-size-4" />
        Add to chat
      </Button>
      {onQuickAsk && (
        <Button variant="ghost2" size="sm" className={ACTION_CLASS} onClick={onQuickAsk}>
          <Sparkles className="tw-size-4" />
          Quick Ask
        </Button>
      )}
    </div>
  );
}

type PopoverTarget = React.RefObject<{
  getBoundingClientRect: () => DOMRect;
  contextElement?: Element;
}>;

function targetOf(box: Range | Element): PopoverTarget {
  const contextElement = "startContainer" in box ? box.startContainer.parentElement : box;
  return {
    current: {
      getBoundingClientRect: () => box.getBoundingClientRect(),
      contextElement: contextElement ?? undefined,
    },
  };
}

const MESSAGE_SELECTOR = "[data-message-id]";

function textOffset(root: Element, node: Node, offset: number): number {
  const before = root.ownerDocument.createRange();
  before.setStart(root, 0);
  before.setEnd(node, offset);
  return before.toString().length;
}

function rangeAt(root: Element, start: number, end: number): Range | null {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = root.ownerDocument.createRange();
  let seen = 0;
  let started = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = (node as Text).length;
    if (!started && start <= seen + length) {
      range.setStart(node, start - seen);
      started = true;
    }
    if (started && end <= seen + length) {
      range.setEnd(node, end - seen);
      return range;
    }
    seen += length;
  }
  return null;
}

function quoteRange(scopeEl: HTMLElement, quote: QuoteContext): Range | null {
  const anchor = quote.sourceType === "chat" ? quote.anchor : undefined;
  if (!anchor) return null;
  const messageEl = Array.from(scopeEl.querySelectorAll<HTMLElement>(MESSAGE_SELECTOR)).find(
    (el) => el.dataset.messageId === anchor.messageId
  );
  const range = messageEl ? rangeAt(messageEl, anchor.start, anchor.end) : null;
  return range?.toString() === anchor.text ? range : null;
}

function isShown(range: Range | null): range is Range {
  return range !== null && range.getClientRects().length > 0;
}

interface SelectedPassage {
  text: string;
  anchor: ChatQuoteAnchor;
  target: PopoverTarget;
}

const EDITABLE_SELECTOR = "[contenteditable]:not([contenteditable='false']), textarea, input";

function selectedPassage(scopeEl: HTMLElement): SelectedPassage | null {
  const selection = scopeEl.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0).cloneRange();
  const text = selection.toString().trim();
  if (!text || !scopeEl.contains(range.commonAncestorContainer)) return null;
  // Text selected in the composer is the user's unsent draft, not a passage from the conversation. https://github.com/Brevilabs/obsidian-copilot-private/issues/1045
  const ancestor = range.commonAncestorContainer;
  const ancestorEl =
    ancestor.nodeType === Node.ELEMENT_NODE ? (ancestor as Element) : ancestor.parentElement;
  if (ancestorEl?.closest(EDITABLE_SELECTOR)) return null;
  // A quote stays inside one message so its passage can be highlighted and found again. https://github.com/Brevilabs/obsidian-copilot-private/issues/1091
  const messageEl = ancestorEl?.closest<HTMLElement>(MESSAGE_SELECTOR);
  const messageId = messageEl?.dataset.messageId;
  if (!messageEl || !messageId) return null;
  return {
    text,
    anchor: {
      messageId,
      start: textOffset(messageEl, range.startContainer, range.startOffset),
      end: textOffset(messageEl, range.endContainer, range.endOffset),
      text: range.toString(),
    },
    target: targetOf(range),
  };
}

const QUOTE_HIGHLIGHT = "copilot-chat-quote";
const OPEN_QUOTE_HIGHLIGHT = "copilot-chat-quote-open";

function useQuoteHighlights(
  scopeEl: HTMLElement | null,
  quotes: readonly QuoteContext[],
  openId: string | undefined
): void {
  useEffect(() => {
    const view = scopeEl?.ownerDocument.defaultView;
    if (!scopeEl || !view) return;
    const highlight = (name: string, priority: number) => {
      const existing = view.CSS.highlights.get(name);
      if (existing) return existing;
      const created = new view.Highlight();
      created.priority = priority;
      view.CSS.highlights.set(name, created);
      return created;
    };
    const quoted = highlight(QUOTE_HIGHLIGHT, 0);
    const open = highlight(OPEN_QUOTE_HIGHLIGHT, 1);
    let drawn: [Highlight, Range][] = [];
    const clear = () => drawn.forEach(([layer, range]) => layer.delete(range));
    const draw = () => {
      clear();
      drawn = quotes.flatMap((quote): [Highlight, Range][] => {
        const range = quoteRange(scopeEl, quote);
        return range ? [[quote.id === openId ? open : quoted, range]] : [];
      });
      drawn.forEach(([layer, range]) => layer.add(range));
    };
    draw();
    // Streaming, paging and re-rendered messages replace the text a range points at. https://github.com/Brevilabs/obsidian-copilot-private/issues/1091
    const observer = new MutationObserver(draw);
    observer.observe(scopeEl, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      clear();
    };
  }, [scopeEl, quotes, openId]);
}

interface ChatQuotePopoverContentProps {
  target: PopoverTarget;
  container?: HTMLElement | null;
  boundary?: Element | null;
  onClose: () => void;
  children: React.ReactNode;
}

export function ChatQuotePopoverContent({
  target,
  container,
  boundary = container,
  onClose,
  children,
}: ChatQuotePopoverContentProps) {
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={target} />
      <PopoverContent
        container={container}
        collisionBoundary={boundary}
        collisionPadding={8}
        side="top"
        hideWhenDetached
        className="tw-w-auto tw-max-w-[var(--radix-popover-content-available-width)] tw-p-1"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export interface OpenedChatQuote {
  id: string;
  badge?: HTMLElement;
}

interface ChatQuotePopoverProps {
  scopeEl: HTMLElement | null;
  container?: HTMLElement | null;
  quotes: readonly QuoteContext[];
  setQuotes: React.Dispatch<React.SetStateAction<QuoteContext[]>>;
  opened: OpenedChatQuote | null;
  onOpenedChange: (opened: OpenedChatQuote | null) => void;
}

export function ChatQuotePopover({
  scopeEl,
  container,
  quotes,
  setQuotes,
  opened,
  onOpenedChange,
}: ChatQuotePopoverProps) {
  const [passage, setPassage] = useState<SelectedPassage | null>(null);
  const openQuote = opened ? quotes.find((quote) => quote.id === opened.id) : undefined;
  useQuoteHighlights(scopeEl, quotes, openQuote?.id);

  useEffect(() => {
    if (!scopeEl) return;
    const read = () => {
      const next = selectedPassage(scopeEl);
      if (next) setPassage(next);
      return next !== null;
    };
    const readOrOpen = (event: PointerEvent) => {
      if (read()) return;
      const hit = [...quotes]
        .reverse()
        .find((quote) =>
          Array.from(quoteRange(scopeEl, quote)?.getClientRects() ?? []).some(
            (rect) =>
              event.clientX >= rect.left &&
              event.clientX <= rect.right &&
              event.clientY >= rect.top &&
              event.clientY <= rect.bottom
          )
        );
      if (hit) onOpenedChange({ id: hit.id });
    };
    // A selection made or resized with Shift+Arrow ends on a keyup, which reaches the document rather than the chat. https://github.com/Brevilabs/obsidian-copilot-private/issues/1045
    const readAfterShift = (event: KeyboardEvent) => {
      if (event.shiftKey || event.key === "Shift") read();
    };
    const doc = scopeEl.ownerDocument;
    scopeEl.addEventListener("pointerup", readOrOpen);
    doc.addEventListener("keyup", readAfterShift);
    return () => {
      scopeEl.removeEventListener("pointerup", readOrOpen);
      doc.removeEventListener("keyup", readAfterShift);
    };
  }, [scopeEl, quotes, onOpenedChange]);

  const openRange = scopeEl && openQuote ? quoteRange(scopeEl, openQuote) : null;
  const scrolledFor = useRef<OpenedChatQuote | null>(null);
  useLayoutEffect(() => {
    if (scrolledFor.current === opened) return;
    scrolledFor.current = opened;
    if (!opened?.badge || !isShown(openRange)) return;
    const textEl = openRange.startContainer.parentElement;
    const scroller = textEl && getScrollableParent(textEl);
    if (!scroller) return;
    const passage = openRange.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    scroller.scrollTop += passage.top + passage.height / 2 - (view.top + view.height / 2);
  });

  if (openQuote) {
    const target = isShown(openRange)
      ? targetOf(openRange)
      : opened?.badge && targetOf(opened.badge);
    if (!target) return null;
    const close = () => onOpenedChange(null);
    return (
      <ChatQuotePopoverContent target={target} container={container} onClose={close}>
        <ChatQuoteCommentForm
          key={openQuote.id}
          passage={openQuote.content}
          initialComment={openQuote.comment}
          onSubmit={(comment) => {
            setQuotes((previous) =>
              previous.map((quote) => (quote.id === openQuote.id ? { ...quote, comment } : quote))
            );
            close();
          }}
          onDelete={() => {
            setQuotes((previous) => previous.filter((quote) => quote.id !== openQuote.id));
            close();
          }}
        />
      </ChatQuotePopoverContent>
    );
  }

  if (!passage) return null;
  const add = () => {
    const quote: ChatReplyQuoteContext = {
      id: uuidv4(),
      sourceType: "chat",
      content: passage.text,
      anchor: passage.anchor,
    };
    setQuotes((previous) => [...previous, quote]);
    scopeEl?.ownerDocument.getSelection()?.removeAllRanges();
    setPassage(null);
    onOpenedChange({ id: quote.id });
  };
  return (
    <ChatQuotePopoverContent
      target={passage.target}
      container={container}
      onClose={() => setPassage(null)}
    >
      <ChatQuoteActions onAdd={add} />
    </ChatQuotePopoverContent>
  );
}
