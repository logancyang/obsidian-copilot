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
  height: number;
  room: number;
}

// The home shows only the chats that fit under the input, so it lays every candidate out once, counts how many fit,
// and lays out again before the pane paints. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
export function useHomeChatRoom(layout: HTMLElement | null, chats: unknown): number {
  const [height, setHeight] = useState(0);
  const [measured, setMeasured] = useState<MeasuredRoom | null>(null);
  useLayoutEffect(() => {
    if (!layout) return;
    const observer = new ResizeObserver(() => flushSync(() => setHeight(layout.clientHeight)));
    observer.observe(layout);
    return () => observer.disconnect();
  }, [layout]);
  const room =
    measured && measured.chats === chats && measured.height === height
      ? measured.room
      : Number.POSITIVE_INFINITY;
  useLayoutEffect(() => {
    if (!layout || room !== Number.POSITIVE_INFINITY) return;
    setMeasured({ chats, height, room: fittingChatCount(layout) });
  }, [layout, room, chats, height]);
  return room;
}
