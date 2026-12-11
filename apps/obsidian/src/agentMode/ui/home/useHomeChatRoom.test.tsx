import { fittingChatCount, useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import { act, renderHook } from "@testing-library/react";

const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

interface LayoutFixture {
  layout: HTMLElement;
  setHeight: (height: number) => void;
  measured: () => number;
}

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, height: bottom - top } as DOMRect;
}

function layoutOf(chatHeights: readonly number[], height: number, tiles = 0): LayoutFixture {
  const layout = document.createElement("div");
  const list = document.createElement("div");
  list.setAttribute("data-recent-chat-list", "");
  layout.append(list);
  let bottom = LIST_TOP;
  for (const [index, chatHeight] of chatHeights.entries()) {
    const tiled = index < tiles;
    const card = document.createElement("div");
    card.setAttribute("data-recent-chat-card", String(bottom));
    bottom += chatHeight;
    const cardBottom = bottom;
    card.getBoundingClientRect = () =>
      rect(cardBottom - chatHeight, tiled ? cardBottom - 1 : cardBottom);
    if (tiled) {
      const tile = document.createElement("div");
      tile.setAttribute("data-chat-tile", "");
      tile.getBoundingClientRect = () => rect(cardBottom - chatHeight, cardBottom);
      tile.append(card);
      list.append(tile);
    } else {
      list.append(card);
    }
  }
  const contentHeight = bottom + BELOW_LIST;
  let current = height;
  let reads = 0;
  Object.defineProperty(layout, "clientHeight", { get: () => current });
  Object.defineProperty(layout, "scrollHeight", {
    get: () => {
      reads += 1;
      return Math.max(current, contentHeight);
    },
  });
  return {
    layout,
    setHeight: (next) => {
      current = next;
    },
    measured: () => reads,
  };
}

const LIST_TOP = 300;
const BELOW_LIST = 60;
const observers: Array<() => void> = [];

class FakeResizeObserver {
  constructor(private callback: () => void) {
    observers.push(() => this.callback());
  }
  observe(): void {}
  disconnect(): void {}
}

describe("useHomeChatRoom", () => {
  describe("fittingChatCount()", () => {
    it(`counts every chat when they all fit (${ISSUE_1146})`, () => {
      const { layout } = layoutOf([44, 44, 44], 1000);

      expect(fittingChatCount(layout)).toBe(3);
    });

    it(`drops chats from the end, last priority first, until what they free covers the overflow, so the home never scrolls (${ISSUE_1146})`, () => {
      const { layout } = layoutOf([44, 44, 44, 44], 300 + 4 * 44 + BELOW_LIST - 50);

      expect(fittingChatCount(layout)).toBe(2);
    });

    it(`counts a tinted card by its whole tile, border included (${ISSUE_1146})`, () => {
      const { layout } = layoutOf([60, 80, 44], 300 + 184 + BELOW_LIST - 45, 2);

      expect(fittingChatCount(layout)).toBe(1);
    });

    it(`fits no chat when even the first does not fit, as in a very short pane (${ISSUE_1146})`, () => {
      const { layout } = layoutOf([44, 44], 310);

      expect(fittingChatCount(layout)).toBe(0);
    });
  });

  describe("useHomeChatRoom()", () => {
    beforeEach(() => {
      observers.length = 0;
      (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    });

    afterEach(() => {
      delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    });

    it(`gives no limit while there is no layout to measure (${ISSUE_1146})`, () => {
      const { result } = renderHook(() => useHomeChatRoom(null, "picks"));

      expect(result.current).toBe(Number.POSITIVE_INFINITY);
    });

    it(`measures how many chats fit once laid out, measures again as the pane's height changes, and lets more in as it grows (${ISSUE_1146})`, () => {
      const fixture = layoutOf([44, 44, 44, 44], 300 + 4 * 44 + BELOW_LIST - 50);
      const { result } = renderHook(() => useHomeChatRoom(fixture.layout, "picks"));
      expect(result.current).toBe(2);

      fixture.setHeight(2000);
      act(() => observers.forEach((observe) => observe()));

      expect(result.current).toBe(4);
    });

    it(`keeps its count while the chats and the height stay the same, and measures again for other chats (${ISSUE_1146})`, () => {
      const fixture = layoutOf([44, 44, 44], 1000);
      const { result, rerender } = renderHook(({ key }) => useHomeChatRoom(fixture.layout, key), {
        initialProps: { key: "first" },
      });
      const reads = fixture.measured();

      rerender({ key: "first" });
      expect(fixture.measured()).toBe(reads);

      rerender({ key: "second" });
      expect(fixture.measured()).toBeGreaterThan(reads);
      expect(result.current).toBe(3);
    });
  });
});
