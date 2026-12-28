import { highlightLayer, rangeAt } from "@/utils/dom/textHighlights";
import { EVENT_NAMES } from "@/constants";
import { EventTargetContext } from "@/context";
import { getScrollableParent } from "@/utils/dom/scrollableParent";
import { useContext, useEffect, useMemo, useState } from "react";

export const CHAT_FIND_TEXT = { "data-chat-find-text": "" } as const;

const MESSAGE_SELECTOR = "[data-message-id]";
const FIND_TEXT_SELECTOR = "[data-chat-find-text]";
const FIND_HIGHLIGHT = "copilot-chat-find";
const CURRENT_FIND_HIGHLIGHT = "copilot-chat-find-current";

export interface FindableMessage {
  id: string;
  text: string;
}

export interface ChatFindMatch {
  messageId: string;
  occurrence: number;
}

const EMPTY_MATCHES: readonly ChatFindMatch[] = Object.freeze([]);

function queryPattern(query: string): RegExp | null {
  if (!query) return null;
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
}

export function findMatches(
  messages: readonly FindableMessage[],
  query: string
): readonly ChatFindMatch[] {
  const pattern = queryPattern(query);
  if (!pattern) return EMPTY_MATCHES;
  return messages.flatMap(({ id, text }) =>
    Array.from(text.matchAll(pattern), (_, occurrence) => ({ messageId: id, occurrence }))
  );
}

export function findTextRanges(root: Element, query: string): Range[] {
  const pattern = queryPattern(query);
  if (!pattern) return [];
  return Array.from(root.querySelectorAll(FIND_TEXT_SELECTOR)).flatMap((region) => {
    const ranges: Range[] = [];
    for (const match of (region.textContent ?? "").matchAll(pattern)) {
      const range = rangeAt(region, match.index, match.index + match[0].length);
      if (range) ranges.push(range);
    }
    return ranges;
  });
}

const USER_SCROLL_EVENTS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

function scrollToRange(range: Range, row: HTMLElement): void {
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  // A wide table or code block in a message scrolls sideways on its own, so the match centers across it and down the transcript. https://github.com/logancyang/obsidian-copilot/issues/4867
  const textEl = range.startContainer.parentElement;
  const inner = textEl && getScrollableParent(textEl);
  if (inner && row.contains(inner)) {
    const box = inner.getBoundingClientRect();
    inner.scrollLeft += rect.left + rect.width / 2 - (box.left + box.width / 2);
  }
  const scroller = getScrollableParent(row);
  if (!scroller) return;
  const view = scroller.getBoundingClientRect();
  scroller.scrollTop += rect.top + rect.height / 2 - (view.top + view.height / 2);
}

function useFindHighlights(
  scopeEl: HTMLElement | null,
  query: string,
  target: ChatFindMatch | undefined
): void {
  const targetId = target?.messageId;
  const targetOccurrence = target?.occurrence ?? 0;
  useEffect(() => {
    const view = scopeEl?.ownerDocument.defaultView;
    if (!scopeEl || !view || !query) return;
    const all = highlightLayer(view, FIND_HIGHLIGHT, 0);
    const current = highlightLayer(view, CURRENT_FIND_HIGHLIGHT, 1);
    // Older messages keep rendering and resizing after a jump and push the match away, so the view follows it until the user scrolls. https://github.com/logancyang/obsidian-copilot/issues/4867
    let following = true;
    let currentMatch: { range: Range; row: HTMLElement } | undefined;
    const stopFollowing = () => (following = false);
    const follow = () => {
      if (following && currentMatch) scrollToRange(currentMatch.range, currentMatch.row);
    };
    const resizes = new ResizeObserver(follow);
    let drawn: [Highlight, Range][] = [];
    const clear = () => drawn.forEach(([highlight, range]) => highlight.delete(range));
    const draw = () => {
      clear();
      drawn = [];
      currentMatch = undefined;
      for (const row of scopeEl.querySelectorAll<HTMLElement>(MESSAGE_SELECTOR)) {
        resizes.observe(row);
        const ranges = findTextRanges(row, query);
        const at =
          row.dataset.messageId === targetId ? Math.min(targetOccurrence, ranges.length - 1) : -1;
        ranges.forEach((range, i) => drawn.push([i === at ? current : all, range]));
        if (at >= 0) currentMatch = { range: ranges[at], row };
      }
      drawn.forEach(([highlight, range]) => highlight.add(range));
      follow();
    };
    draw();
    // Streaming, paging and re-rendered Markdown replace the text a range points at. https://github.com/logancyang/obsidian-copilot/issues/4867
    const observer = new MutationObserver(draw);
    observer.observe(scopeEl, { childList: true, subtree: true, characterData: true });
    USER_SCROLL_EVENTS.forEach((name) =>
      scopeEl.addEventListener(name, stopFollowing, { passive: true })
    );
    return () => {
      observer.disconnect();
      resizes.disconnect();
      USER_SCROLL_EVENTS.forEach((name) => scopeEl.removeEventListener(name, stopFollowing));
      clear();
    };
  }, [scopeEl, query, targetId, targetOccurrence]);
}

export interface ChatFind {
  open: boolean;
  focusRequest: number;
  query: string;
  setQuery: (query: string) => void;
  current: number;
  total: number;
  next: () => void;
  previous: () => void;
  close: () => void;
  revealMessageId: string | undefined;
}

export function useChatFind(
  scopeEl: HTMLElement | null,
  getMessages: () => readonly FindableMessage[],
  enabled: boolean
): ChatFind {
  const eventTarget = useContext(EventTargetContext);
  const [focusRequest, setFocusRequest] = useState(0);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<number | null>(null);
  const open = focusRequest > 0;
  function close() {
    setFocusRequest(0);
    setIndex(null);
  }
  if (open && !enabled) close();

  useEffect(() => {
    if (!enabled) return;
    const handleFind = () => setFocusRequest((count) => count + 1);
    eventTarget?.addEventListener(EVENT_NAMES.FIND_IN_CHAT, handleFind);
    return () => eventTarget?.removeEventListener(EVENT_NAMES.FIND_IN_CHAT, handleFind);
  }, [eventTarget, enabled]);

  const shownQuery = open ? query : "";
  const matches = useMemo(
    () => (shownQuery ? findMatches(getMessages(), shownQuery) : EMPTY_MATCHES),
    [getMessages, shownQuery]
  );
  const total = matches.length;
  // Each new query starts at the newest match, even when the user clears and retypes it. https://github.com/logancyang/obsidian-copilot/issues/4867
  const current = Math.min(index ?? total - 1, total - 1);
  const target = matches[current];
  useFindHighlights(scopeEl, shownQuery, target);

  function step(by: number) {
    if (total) setIndex((current + by + total) % total);
  }

  return {
    open,
    focusRequest,
    query,
    setQuery(value) {
      setQuery(value);
      setIndex(null);
    },
    current,
    total,
    next: () => step(1),
    previous: () => step(-1),
    close,
    revealMessageId: target?.messageId,
  };
}
