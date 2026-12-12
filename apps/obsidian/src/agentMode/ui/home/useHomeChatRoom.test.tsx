import { fittingChatCount, useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import { act, renderHook } from "@testing-library/react";

const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

interface LayoutFixture {
  layout: HTMLElement;
  column: HTMLElement;
  input: HTMLElement;
  setHeight: (height: number) => void;
  growColumn: (height: number) => void;
  measured: () => number;
}

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, height: bottom - top } as DOMRect;
}

function layoutOf(chatHeights: readonly number[], height: number, tiles = 0): LayoutFixture {
  const layout = document.createElement("div");
  const input = document.createElement("div");
  input.setAttribute("data-chat-room-watch", "");
  const list = document.createElement("div");
  list.setAttribute("data-recent-chat-list", "");
  layout.append(input, list);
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
  let contentHeight = bottom + BELOW_LIST;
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
    column: list,
    input,
    setHeight: (next) => {
      current = next;
    },
    growColumn: (grown) => {
      contentHeight += grown;
    },
    measured: () => reads,
  };
}

const LIST_TOP = 300;
const BELOW_LIST = 60;
const observers: FakeResizeObserver[] = [];

class FakeResizeObserver {
  readonly targets = new Set<Element>();
  constructor(readonly callback: () => void) {
    observers.push(this);
  }
  observe(target: Element): void {
    this.targets.add(target);
  }
  disconnect(): void {
    this.targets.clear();
  }
}

function resize(target: Element): void {
  act(() => {
    for (const observer of observers) {
      if (observer.targets.has(target)) observer.callback();
    }
  });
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

    it(`counts the room kept under the column, which the pane's scroll height leaves out, so the last chat never sits on the pane's edge (${ISSUE_1146})`, () => {
      const height = 300 + 4 * 44 + BELOW_LIST;
      const { layout } = layoutOf([44, 44, 44, 44], height);
      const room = document.createElement("div");
      room.getBoundingClientRect = () => rect(height - 16, height + 50);
      layout.append(room);
      layout.getBoundingClientRect = () => rect(0, height);

      expect(fittingChatCount(layout)).toBe(2);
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
      resize(fixture.layout);

      expect(result.current).toBe(4);
    });

    it(`measures again when the column grows in a pane of the same height, as when a long draft makes the input taller, so the home still never scrolls (${ISSUE_1146})`, () => {
      const fixture = layoutOf([44, 44, 44, 44], 1000);
      const { result } = renderHook(() => useHomeChatRoom(fixture.layout, "picks"));
      resize(fixture.layout);
      expect(result.current).toBe(4);

      fixture.growColumn(500);
      resize(fixture.input);

      expect(result.current).toBe(3);
    });

    it(`watches only the pane and what is marked for watching, never the column or the room around it, which its own count resizes, so a re-count settles in one pass with no ResizeObserver loop (${ISSUE_1146})`, () => {
      const fixture = layoutOf([44, 44, 44, 44], 1000);
      renderHook(() => useHomeChatRoom(fixture.layout, "picks"));

      expect([...observers.flatMap((observer) => [...observer.targets])]).toEqual([
        fixture.layout,
        fixture.input,
      ]);
    });

    it(`watches the pane with the ResizeObserver of the window it is in, so a home moved to a popout window measures again as that window resizes (${ISSUE_1146})`, () => {
      const fixture = layoutOf([44, 44, 44, 44], 2000);
      Object.defineProperty(fixture.layout, "win", {
        value: { ResizeObserver: FakeResizeObserver },
      });
      (window as { ResizeObserver?: unknown }).ResizeObserver = class {
        observe(): void {}
        disconnect(): void {}
      };
      const { result } = renderHook(() => useHomeChatRoom(fixture.layout, "picks"));
      expect(result.current).toBe(4);

      fixture.setHeight(300 + 4 * 44 + BELOW_LIST - 50);
      resize(fixture.layout);

      expect(result.current).toBe(2);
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
