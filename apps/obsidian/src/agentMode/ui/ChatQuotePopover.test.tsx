import {
  ChatQuoteCommentForm,
  ChatQuoteActions,
  ChatQuotePopover,
  type OpenedChatQuote,
} from "@/agentMode/ui/ChatQuotePopover";
import type { QuoteContext } from "@/types/message";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const RECT = { x: 10, y: 10, top: 10, left: 10, right: 90, bottom: 26, width: 80, height: 16 };

class FakeHighlight extends Set<Range> {
  priority = 0;
}

function highlighted(name: string): string[] {
  return Array.from(CSS.highlights.get(name) ?? [], (range) => (range as Range).toString());
}

function select(node: Node, start = 0, end = node.textContent?.length ?? 0): void {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

const NO_QUOTES: QuoteContext[] = [];

function Transcript({
  initialQuotes = NO_QUOTES,
  onQuotes,
}: {
  initialQuotes?: QuoteContext[];
  onQuotes: (quotes: QuoteContext[]) => void;
}) {
  const [chat, setChat] = React.useState<HTMLDivElement | null>(null);
  const [quotes, setQuotes] = React.useState<QuoteContext[]>(initialQuotes);
  const [opened, setOpened] = React.useState<OpenedChatQuote | null>(null);
  const [rewritten, setRewritten] = React.useState(false);
  const [sent, setSent] = React.useState<QuoteContext[] | null>(null);
  React.useEffect(() => onQuotes(quotes), [quotes, onQuotes]);
  return (
    <>
      <div ref={setChat} data-testid="chat" style={{ overflowY: "auto" }}>
        <div data-message-id="m1">
          <p data-testid="first">
            {rewritten ? "Use SQLite for the index." : "Use Postgres for the index."}
          </p>
        </div>
        <div data-message-id="m2">
          <p data-testid="second">Then add a cache.</p>
        </div>
        <div contentEditable suppressContentEditableWarning data-testid="composer">
          <p>My unsent draft.</p>
        </div>
      </div>
      <p data-testid="outside">A note in the editor.</p>
      {quotes.map((quote) => (
        <button
          type="button"
          key={quote.id}
          onClick={(event) => setOpened({ id: quote.id, badge: event.currentTarget })}
        >
          {`Badge ${quote.content}`}
        </button>
      ))}
      <button type="button" onClick={() => setRewritten(true)}>
        Rewrite
      </button>
      <button
        type="button"
        onClick={() => {
          setSent(quotes);
          setQuotes([]);
        }}
      >
        Queue
      </button>
      <button type="button" onClick={() => sent && setQuotes(sent)}>
        Pull back
      </button>
      <ChatQuotePopover
        scopeEl={chat}
        quotes={quotes}
        setQuotes={setQuotes}
        opened={opened}
        onOpenedChange={setOpened}
      />
    </>
  );
}

function renderTranscript(initialQuotes?: QuoteContext[]) {
  const onQuotes = jest.fn();
  render(<Transcript initialQuotes={initialQuotes} onQuotes={onQuotes} />);
  const quotes = (): QuoteContext[] => onQuotes.mock.lastCall[0];
  return { chat: screen.getByTestId("chat"), quotes };
}

function quotePassage(chat: HTMLElement, node: Node, start?: number, end?: number) {
  select(node, start, end);
  act(() => {
    fireEvent.pointerUp(chat);
  });
  fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), {
    key: "Escape",
    cancelable: true,
  });
}

function clickAt(chat: HTMLElement, clientX: number, clientY: number) {
  act(() => {
    chat.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX, clientY }));
  });
}

describe("ChatQuotePopover", () => {
  const { getBoundingClientRect, getClientRects } = Range.prototype;
  beforeAll(() => {
    Range.prototype.getBoundingClientRect = () => RECT as DOMRect;
    Range.prototype.getClientRects = function (this: Range) {
      return (this.collapsed ? [] : [RECT]) as unknown as DOMRectList;
    };
    Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true });
    Object.defineProperty(window, "CSS", {
      value: { highlights: new Map<string, Highlight>() },
      configurable: true,
    });
  });
  afterAll(() => {
    Range.prototype.getBoundingClientRect = getBoundingClientRect;
    Range.prototype.getClientRects = getClientRects;
  });
  afterEach(() => {
    document.getSelection()?.removeAllRanges();
    CSS.highlights.clear();
  });

  describe("ChatQuoteCommentForm()", () => {
    it("opens an existing comment filled in and saves the edited, trimmed text", () => {
      const onSubmit = jest.fn();
      render(
        <ChatQuoteCommentForm
          passage="Use Postgres"
          initialComment="Why?"
          onSubmit={onSubmit}
          onDelete={jest.fn()}
        />
      );
      const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Comment" });
      expect(box.value).toBe("Why?");

      fireEvent.change(box, { target: { value: "  Why not SQLite?  " } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(onSubmit).toHaveBeenCalledWith("Why not SQLite?");
    });

    it("focuses an existing comment with the caret after its last character, so typing adds to it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1099", () => {
      render(
        <ChatQuoteCommentForm
          passage="Use Postgres"
          initialComment="Why?"
          onSubmit={jest.fn()}
          onDelete={jest.fn()}
        />
      );
      const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Comment" });

      expect(document.activeElement).toBe(box);
      expect([box.selectionStart, box.selectionEnd]).toEqual([4, 4]);
    });

    it("saves an emptied comment as no comment, which leaves a plain quote, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", () => {
      const onSubmit = jest.fn();
      render(
        <ChatQuoteCommentForm
          passage="Use Postgres"
          initialComment="Why?"
          onSubmit={onSubmit}
          onDelete={jest.fn()}
        />
      );

      fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), {
        target: { value: "   " },
      });
      fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), { key: "Enter" });

      expect(onSubmit).toHaveBeenCalledWith(undefined);
    });

    it("keeps the comment open on Shift+Enter and on Enter during IME composition for https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", () => {
      const onSubmit = jest.fn();
      render(
        <ChatQuoteCommentForm passage="Use Postgres" onSubmit={onSubmit} onDelete={jest.fn()} />
      );
      const box = screen.getByRole("textbox", { name: "Comment" });

      fireEvent.change(box, { target: { value: "first line" } });
      fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
      fireEvent.keyDown(box, { key: "Enter", isComposing: true });

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("deletes the quote from its Delete button", () => {
      const onDelete = jest.fn();
      render(
        <ChatQuoteCommentForm passage="Use Postgres" onSubmit={jest.fn()} onDelete={onDelete} />
      );

      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      expect(onDelete).toHaveBeenCalledTimes(1);
    });
  });

  describe("ChatQuoteActions()", () => {
    it("adds the selected passage when Add to chat is chosen, and offers nothing else without Quick Ask", () => {
      const onAdd = jest.fn();
      render(<ChatQuoteActions onAdd={onAdd} />);

      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));

      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(screen.getAllByRole("button")).toHaveLength(1);
    });

    it("offers Quick Ask beside Add to chat when the selection can open it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1100", () => {
      const onAdd = jest.fn();
      const onQuickAsk = jest.fn();
      render(<ChatQuoteActions onAdd={onAdd} onQuickAsk={onQuickAsk} />);

      fireEvent.click(screen.getByRole("button", { name: "Quick Ask" }));

      expect(onQuickAsk).toHaveBeenCalledTimes(1);
      expect(onAdd).not.toHaveBeenCalled();
      expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Add to chat",
        "Quick Ask",
      ]);
    });
  });

  describe("ChatQuotePopover()", () => {
    it("adds the passage selected in a message with where it sits, clears the selection, and highlights it", () => {
      const { chat, quotes } = renderTranscript();

      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);

      expect(quotes()).toEqual([
        {
          id: expect.any(String),
          sourceType: "chat",
          content: "Postgres",
          anchor: { messageId: "m1", start: 4, end: 12, text: "Postgres" },
        },
      ]);
      expect(document.getSelection()?.isCollapsed ?? true).toBe(true);
      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
      expect(highlighted("copilot-chat-quote")).toEqual(["Postgres"]);
    });

    it("offers Add to chat for a selection in a popout window, whose ranges are not this window's Range", () => {
      const { chat } = renderTranscript();
      const ownRange = window.Range;
      window.Range = class PopoutRange {} as unknown as typeof Range;
      try {
        select(screen.getByTestId("first").firstChild!, 4, 12);
        act(() => {
          fireEvent.pointerUp(chat);
        });
      } finally {
        window.Range = ownRange;
      }

      expect(screen.getByRole("button", { name: "Add to chat" })).toBeTruthy();
    });

    it("quotes the passage on Add to chat and keeps it highlighted while its optional comment is written", () => {
      const { chat, quotes } = renderTranscript();
      select(screen.getByTestId("first").firstChild!, 4, 12);

      act(() => {
        fireEvent.pointerUp(chat);
      });
      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));

      expect(quotes()).toMatchObject([{ content: "Postgres" }]);
      expect(quotes()[0].comment).toBeUndefined();
      expect(highlighted("copilot-chat-quote-open")).toEqual(["Postgres"]);
      fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), {
        target: { value: "Why not SQLite?" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(quotes()).toMatchObject([{ content: "Postgres", comment: "Why not SQLite?" }]);
      expect(highlighted("copilot-chat-quote")).toEqual(["Postgres"]);
      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
    });

    it("keeps the quote, without a comment, when the comment box opened by Add to chat is closed", () => {
      const { chat, quotes } = renderTranscript();
      select(screen.getByTestId("first").firstChild!, 4, 12);
      act(() => {
        fireEvent.pointerUp(chat);
      });
      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));

      fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), {
        key: "Escape",
        cancelable: true,
      });

      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
      expect(quotes()).toEqual([expect.objectContaining({ content: "Postgres" })]);
      expect(quotes()[0].comment).toBeUndefined();
    });

    it("follows a selection made or resized with Shift+Arrow and keeps it once the comment box takes focus for https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", () => {
      const { quotes } = renderTranscript();
      const text = screen.getByTestId("first").firstChild!;
      select(text, 4, 12);
      act(() => {
        fireEvent.keyUp(document, { key: "ArrowRight", shiftKey: true });
      });
      select(text, 4, 16);
      act(() => {
        fireEvent.keyUp(document, { key: "Shift" });
      });

      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));
      const box = screen.getByRole("textbox", { name: "Comment" });
      document.getSelection()?.removeAllRanges();
      fireEvent.keyUp(box, { key: "Shift" });
      fireEvent.change(box, { target: { value: "Why not SQLite?" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(quotes()).toMatchObject([{ content: "Postgres for", comment: "Why not SQLite?" }]);
    });

    it("offers nothing for a selection in the composer, which is the user's unsent draft, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", () => {
      const { chat } = renderTranscript();
      select(screen.getByTestId("composer").querySelector("p")!.firstChild!);

      act(() => {
        fireEvent.pointerUp(chat);
      });

      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
    });

    it("offers nothing for a selection that crosses from one message into the next, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", () => {
      const { chat } = renderTranscript();
      const range = document.createRange();
      range.setStart(screen.getByTestId("first").firstChild!, 4);
      range.setEnd(screen.getByTestId("second").firstChild!, 4);
      document.getSelection()!.addRange(range);

      act(() => {
        fireEvent.pointerUp(chat);
      });

      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
    });

    it.each([
      { scenario: "outside the chat", target: "outside" },
      { scenario: "of only whitespace", target: "blank" },
    ])("offers nothing for a selection $scenario", ({ target }) => {
      const { chat } = renderTranscript();
      const node =
        target === "outside"
          ? screen.getByTestId("outside").firstChild!
          : screen.getByTestId("second").appendChild(document.createTextNode("   "));
      select(node);

      act(() => {
        fireEvent.pointerUp(chat);
      });

      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
    });

    it("opens a quote clicked in the chat with a darker highlight, and saving a comment turns it into a comment, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", () => {
      const { chat, quotes } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);

      clickAt(chat, 50, 20);
      expect(highlighted("copilot-chat-quote-open")).toEqual(["Postgres"]);
      expect(highlighted("copilot-chat-quote")).toEqual([]);
      const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Comment" });
      expect(box.value).toBe("");
      fireEvent.change(box, { target: { value: "Why not SQLite?" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(quotes()).toMatchObject([{ content: "Postgres", comment: "Why not SQLite?" }]);
      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
      expect(highlighted("copilot-chat-quote")).toEqual(["Postgres"]);
    });

    it("opens nothing for a click away from every highlight", () => {
      const { chat } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);

      clickAt(chat, 200, 200);

      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
    });

    it("opens the newest quote where highlights overlap, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", () => {
      const { chat } = renderTranscript();
      const text = screen.getByTestId("first").firstChild!;
      quotePassage(chat, text, 4, 12);
      quotePassage(chat, text, 0, 12);

      clickAt(chat, 50, 20);

      expect(screen.getByText("Use Postgres", { selector: "div" })).toBeTruthy();
      expect(highlighted("copilot-chat-quote-open")).toEqual(["Use Postgres"]);
    });

    it("discards an edit closed with Escape and marks that Escape handled, so Obsidian does not switch tabs on it", () => {
      const { chat, quotes } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);
      clickAt(chat, 50, 20);

      const box = screen.getByRole("textbox", { name: "Comment" });
      fireEvent.change(box, { target: { value: "Never mind" } });
      const escapeReachedObsidian = fireEvent.keyDown(box, { key: "Escape" });

      expect(escapeReachedObsidian).toBe(false);
      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
      expect(quotes()[0].comment).toBeUndefined();
    });

    it("deletes an open quote and its highlight", () => {
      const { chat, quotes } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);
      clickAt(chat, 50, 20);

      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      expect(quotes()).toEqual([]);
      expect(highlighted("copilot-chat-quote")).toEqual([]);
      expect(highlighted("copilot-chat-quote-open")).toEqual([]);
    });

    it("scrolls the transcript to center the passage itself, not its paragraph, when its badge opens it", () => {
      const { chat } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);
      chat.scrollTop = 300;
      chat.getBoundingClientRect = () => ({ ...RECT, top: 100, height: 200 }) as DOMRect;

      fireEvent.click(screen.getByRole("button", { name: "Badge Postgres" }));

      expect(chat.scrollTop).toBe(300 + (RECT.top + RECT.height / 2) - (100 + 200 / 2));
      expect(screen.getByRole("textbox", { name: "Comment" })).toBeTruthy();
    });

    it("still opens a quote from its badge, without scrolling or highlighting, once the passage's text has changed, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", async () => {
      const { chat, quotes } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);
      chat.scrollTop = 300;

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Rewrite" }));
      });
      expect(highlighted("copilot-chat-quote")).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: "Badge Postgres" }));
      fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), {
        target: { value: "Still matters" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(chat.scrollTop).toBe(300);
      expect(quotes()).toMatchObject([{ content: "Postgres", comment: "Still matters" }]);
    });

    it("opens a quoted note excerpt from its badge without highlighting the chat, and saves its comment, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1099", () => {
      const { quotes } = renderTranscript([
        {
          id: "n1",
          sourceType: "note",
          quoted: true,
          noteTitle: "Launch",
          notePath: "Plans/Launch.md",
          startLine: 3,
          endLine: 3,
          content: "Use Postgres",
        },
      ]);

      fireEvent.click(screen.getByRole("button", { name: "Badge Use Postgres" }));
      fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), {
        target: { value: "Matches the chat" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(quotes()).toMatchObject([
        { id: "n1", notePath: "Plans/Launch.md", comment: "Matches the chat" },
      ]);
      expect(highlighted("copilot-chat-quote")).toEqual([]);
      expect(highlighted("copilot-chat-quote-open")).toEqual([]);
    });

    it("opens a quote's comment form at its badge when there is no transcript yet, as in a chat with no messages, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1099", () => {
      const setQuotes = jest.fn();
      const badge = document.createElement("button");
      document.body.appendChild(badge);
      render(
        <ChatQuotePopover
          scopeEl={null}
          quotes={[
            {
              id: "n1",
              sourceType: "note",
              quoted: true,
              noteTitle: "Launch",
              notePath: "Plans/Launch.md",
              startLine: 3,
              endLine: 3,
              content: "Ship on Friday",
            },
          ]}
          setQuotes={setQuotes}
          opened={{ id: "n1", badge }}
          onOpenedChange={jest.fn()}
        />
      );

      fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), {
        target: { value: "Too soon" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(setQuotes.mock.lastCall[0]([{ id: "n1" }])).toEqual([
        { id: "n1", comment: "Too soon" },
      ]);
      badge.remove();
    });

    it("drops highlights when the quotes leave the composer and draws them again when they come back", () => {
      const { chat } = renderTranscript();
      quotePassage(chat, screen.getByTestId("first").firstChild!, 4, 12);

      fireEvent.click(screen.getByRole("button", { name: "Queue" }));
      expect(highlighted("copilot-chat-quote")).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: "Pull back" }));

      expect(highlighted("copilot-chat-quote")).toEqual(["Postgres"]);
    });
  });
});
