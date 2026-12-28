import { ChatViewEventTarget, EventTargetContext } from "@/context";
import {
  CHAT_FIND_TEXT,
  findMatches,
  findTextRanges,
  useChatFind,
  type ChatFind,
  type FindableMessage,
} from "@/hooks/useChatFind";
import { act, fireEvent, render } from "@testing-library/react";
import React, { useState } from "react";

class FakeHighlight extends Set<Range> {
  priority = 0;
}

class FakeResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

const MESSAGES: FindableMessage[] = [
  { id: "ask", text: "How do I parse CSV with quoted fields?" },
  { id: "answer", text: "Split on commas, but keep Quoted commas together." },
  { id: "follow-up", text: "Thanks, the quoted case works now." },
];

function highlighted(name: string): string[] {
  return Array.from(CSS.highlights.get(name) ?? [], (range) => (range as Range).toString());
}

interface HarnessProps {
  messages?: readonly FindableMessage[];
  enabled?: boolean;
  wideTables?: boolean;
  onFind: (find: ChatFind) => void;
}

function Harness({
  messages = MESSAGES,
  enabled = true,
  wideTables = false,
  onFind,
}: HarnessProps) {
  const [scopeEl, setScopeEl] = useState<HTMLElement | null>(null);
  onFind(useChatFind(scopeEl, () => messages, enabled));
  return (
    <div ref={setScopeEl}>
      <div data-testid="scroller" style={{ overflowY: "auto" }}>
        {messages.map((message) => (
          <div key={message.id} data-message-id={message.id}>
            <span>Copy {message.text}</span>
            {wideTables ? (
              <div
                {...CHAT_FIND_TEXT}
                data-testid={`table-${message.id}`}
                style={{ overflowX: "auto", overflowY: "auto" }}
              >
                <p>{message.text}</p>
              </div>
            ) : (
              <p {...CHAT_FIND_TEXT}>{message.text}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function renderFind(props: Omit<HarnessProps, "onFind"> = {}) {
  const target = new ChatViewEventTarget();
  let find!: ChatFind;
  const onFind = (next: ChatFind) => (find = next);
  const view = render(
    <EventTargetContext.Provider value={target}>
      <Harness {...props} onFind={onFind} />
    </EventTargetContext.Provider>
  );
  const rerender = (next: Omit<HarnessProps, "onFind">) =>
    view.rerender(
      <EventTargetContext.Provider value={target}>
        <Harness {...next} onFind={onFind} />
      </EventTargetContext.Provider>
    );
  return { target, view, rerender, find: () => find };
}

function search(find: () => ChatFind, target: ChatViewEventTarget, query: string): void {
  act(() => target.requestFind());
  act(() => find().setQuery(query));
}

describe("useChatFind", () => {
  const { getBoundingClientRect } = Range.prototype;
  beforeAll(() => {
    Range.prototype.getBoundingClientRect = () =>
      ({ top: 500, left: 300, height: 20, width: 40 }) as DOMRect;
    Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true });
    Object.defineProperty(window, "ResizeObserver", {
      value: FakeResizeObserver,
      configurable: true,
    });
    Object.defineProperty(window, "CSS", {
      value: { highlights: new Map<string, Highlight>() },
      configurable: true,
    });
  });
  afterAll(() => {
    Range.prototype.getBoundingClientRect = getBoundingClientRect;
  });
  afterEach(() => CSS.highlights.clear());

  describe("findMatches()", () => {
    it("lists every case-insensitive occurrence, message by message, in chat order", () => {
      expect(findMatches(MESSAGES, "quoted")).toEqual([
        { messageId: "ask", occurrence: 0 },
        { messageId: "answer", occurrence: 0 },
        { messageId: "follow-up", occurrence: 0 },
      ]);
    });

    it("matches regular-expression characters as plain text", () => {
      expect(findMatches(MESSAGES, "fields?")).toEqual([{ messageId: "ask", occurrence: 0 }]);
      expect(findMatches(MESSAGES, ".*")).toEqual([]);
    });

    it("finds nothing for an empty query", () => {
      expect(findMatches(MESSAGES, "")).toEqual([]);
    });
  });

  describe("findTextRanges()", () => {
    it("finds matches only inside message text, including across inline formatting", () => {
      const { container: row } = render(
        <div>
          <button type="button">Copy quoted</button>
          <p {...CHAT_FIND_TEXT}>
            Use <b>quo</b>ted fields, quoted rows
          </p>
        </div>
      );

      expect(findTextRanges(row, "QUOTED").map((range) => range.toString())).toEqual([
        "quoted",
        "quoted",
      ]);
    });
  });

  describe("useChatFind()", () => {
    it("opens when the chat asks to find and asks the bar to focus each time", () => {
      const { target, find } = renderFind();
      expect(find().open).toBe(false);

      act(() => target.requestFind());
      expect(find().open).toBe(true);
      expect(find().focusRequest).toBe(1);

      act(() => target.requestFind());
      expect(find().focusRequest).toBe(2);
    });

    it("stays closed while finding is unavailable and closes when the chat leaves the conversation", () => {
      const { target, find, rerender } = renderFind({ enabled: false });
      act(() => target.requestFind());
      expect(find().open).toBe(false);

      rerender({ enabled: true });
      act(() => target.requestFind());
      rerender({ enabled: false });
      rerender({ enabled: true });
      expect(find().open).toBe(false);
    });

    it("counts every match and starts at the newest one, which the chat loads into view, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
      const { target, find } = renderFind();

      search(find, target, "quoted");

      expect(find().total).toBe(3);
      expect(find().current).toBe(2);
      expect(find().revealMessageId).toBe("follow-up");
    });

    it("steps to the next and previous match and wraps around at either end", () => {
      const { target, find } = renderFind();
      search(find, target, "quoted");

      act(() => find().next());
      expect(find().current).toBe(0);
      expect(find().revealMessageId).toBe("ask");

      act(() => find().previous());
      act(() => find().previous());
      expect(find().current).toBe(1);
    });

    it("starts a changed query at its own newest match", () => {
      const { target, find } = renderFind();
      search(find, target, "quoted");
      act(() => find().next());

      act(() => find().setQuery("commas"));

      expect(find().current).toBe(1);
      expect(find().revealMessageId).toBe("answer");
    });

    it("starts at the newest match after clearing and retyping a previous query, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
      const { target, find } = renderFind();
      search(find, target, "quoted");
      act(() => find().next());
      act(() => find().setQuery(""));
      act(() => find().setQuery("quoted"));

      expect(find().revealMessageId).toBe("follow-up");
    });

    it("reports no current match when nothing matches", () => {
      const { target, find } = renderFind();

      search(find, target, "missing");

      expect(find().total).toBe(0);
      expect(find().current).toBe(-1);
      expect(find().revealMessageId).toBeUndefined();
    });

    it("highlights every match in message text and marks the current one", () => {
      const { target, find } = renderFind();

      search(find, target, "quoted");

      expect(highlighted("copilot-chat-find")).toEqual(["quoted", "Quoted"]);
      expect(highlighted("copilot-chat-find-current")).toEqual(["quoted"]);
    });

    it("moves the current mark when stepping to another match", () => {
      const { target, find } = renderFind();
      search(find, target, "quoted");

      act(() => find().next());

      expect(highlighted("copilot-chat-find")).toEqual(["Quoted", "quoted"]);
      expect(highlighted("copilot-chat-find-current")).toEqual(["quoted"]);
    });

    it("clears the highlights on close and shows the same search again when reopened", () => {
      const { target, find } = renderFind();
      search(find, target, "quoted");

      act(() => find().close());
      expect(find().open).toBe(false);
      expect(highlighted("copilot-chat-find")).toEqual([]);
      expect(highlighted("copilot-chat-find-current")).toEqual([]);

      act(() => target.requestFind());
      expect(find().query).toBe("quoted");
      expect(find().total).toBe(3);
    });

    it("centers the current match in the chat and keeps following it until the user scrolls, https://github.com/logancyang/obsidian-copilot/issues/4867", async () => {
      const { target, find, view } = renderFind();
      const scroller = view.getByTestId("scroller");
      scroller.getBoundingClientRect = () => ({ top: 0, height: 200 }) as DOMRect;
      scroller.scrollTop = 0;

      search(find, target, "quoted");
      expect(scroller.scrollTop).toBe(410);

      scroller.scrollTop = 0;
      await act(async () => {
        scroller.appendChild(document.createElement("div"));
      });
      expect(scroller.scrollTop).toBe(410);

      scroller.scrollTop = 0;
      fireEvent.wheel(scroller);
      await act(async () => {
        scroller.appendChild(document.createElement("div"));
      });
      expect(scroller.scrollTop).toBe(0);
    });

    it("scrolls the chat down to a match inside a sideways-scrolling table and centers the match across the table, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
      const { target, find, view } = renderFind({ wideTables: true });
      const scroller = view.getByTestId("scroller");
      scroller.getBoundingClientRect = () => ({ top: 0, height: 200 }) as DOMRect;
      scroller.scrollTop = 0;
      const table = view.getByTestId("table-follow-up");
      table.getBoundingClientRect = () => ({ left: 0, width: 200 }) as DOMRect;
      table.scrollTop = 0;
      table.scrollLeft = 0;

      search(find, target, "quoted");

      expect(scroller.scrollTop).toBe(410);
      expect(table.scrollTop).toBe(0);
      expect(table.scrollLeft).toBe(220);
    });
  });
});
