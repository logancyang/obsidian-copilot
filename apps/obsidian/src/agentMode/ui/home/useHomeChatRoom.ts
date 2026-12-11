import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

function chatBottom(card: Element): number {
  return (card.closest("[data-chat-tile]") ?? card).getBoundingClientRect().bottom;
}

export function fittingChatCount(layout: HTMLElement): number {
  const cards = Array.from(layout.querySelectorAll("[data-recent-chat-card]"));
  const overflow = layout.scrollHeight - layout.clientHeight;
  if (overflow <= 0 || cards.length === 0) return cards.length;
  const bottoms = cards.map(chatBottom);
  const end = bottoms[bottoms.length - 1];
  for (let count = cards.length - 1; count > 0; count--) {
    if (end - bottoms[count - 1] >= overflow) return count;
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
export function useHomeChatRoom(layout: HTMLElement | null, chats: unknown): number {
  const [resizes, setResizes] = useState(0);
  const [measured, setMeasured] = useState<MeasuredRoom | null>(null);
  useLayoutEffect(() => {
    if (!layout) return;
    const observer = new ResizeObserver(() => flushSync(() => setResizes((count) => count + 1)));
    observer.observe(layout);
    for (const child of Array.from(layout.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [layout]);
  const room =
    measured && measured.chats === chats && measured.resizes === resizes
      ? measured.room
      : Number.POSITIVE_INFINITY;
  useLayoutEffect(() => {
    if (!layout || room !== Number.POSITIVE_INFINITY) return;
    setMeasured({ chats, resizes, room: fittingChatCount(layout) });
  }, [layout, room, chats, resizes]);
  return room;
}
