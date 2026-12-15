import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

function chatBottom(card: Element): number {
  return (card.closest("[data-chat-tile]") ?? card).getBoundingClientRect().bottom;
}

export function fittingChatCount(layout: HTMLElement): number {
  const cards = Array.from(layout.querySelectorAll("[data-recent-chat-card]"));
  // Chromium leaves the room kept under the column, an empty spacer, out of the scroll height, so its end is measured too.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const end = layout.lastElementChild?.getBoundingClientRect().bottom ?? 0;
  const overflow = Math.max(
    layout.scrollHeight - layout.clientHeight,
    end - layout.getBoundingClientRect().bottom
  );
  if (overflow <= 0 || cards.length === 0) return cards.length;
  const bottoms = cards.map(chatBottom);
  const lastBottom = bottoms[bottoms.length - 1];
  for (let count = cards.length - 1; count > 0; count--) {
    if (lastBottom - bottoms[count - 1] >= overflow) return count;
  }
  return 0;
}

interface MeasuredRoom {
  chats: unknown;
  resizes: number;
  room: number;
}

// The home shows only the chats that fit under the input, so it lays every candidate out once, counts how many fit,
// and lays out again before the pane paints, whenever the pane or what it holds, as a growing draft, changes size.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
export function useHomeChatRoom(
  layout: HTMLElement | null,
  chats: unknown,
  previews?: unknown
): number {
  const [resizes, setResizes] = useState(0);
  const [measured, setMeasured] = useState<MeasuredRoom | null>(null);
  useLayoutEffect(() => {
    if (!layout) return;
    const { ResizeObserver } = layout.win as typeof window;
    const observer = new ResizeObserver(() => flushSync(() => setResizes((count) => count + 1)));
    observer.observe(layout);
    // The column and the room around it change size with the count itself, and watching them made the count's own
    // second layout a ResizeObserver loop; only what the count never resizes, as the input, is marked for watching.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
    for (const watched of Array.from(layout.querySelectorAll("[data-chat-room-watch]"))) {
      observer.observe(watched);
    }
    return () => observer.disconnect();
  }, [layout]);
  const room =
    measured && measured.chats === chats && measured.resizes === resizes
      ? measured.room
      : Number.POSITIVE_INFINITY;
  useLayoutEffect(() => {
    if (!layout) return;
    // A responding chat can replace a shorter pinned row after the first count and push All chats out of reach.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
    const fitting = fittingChatCount(layout);
    if (fitting < room) setMeasured({ chats, resizes, room: fitting });
  }, [layout, room, chats, resizes, previews]);
  return room;
}
