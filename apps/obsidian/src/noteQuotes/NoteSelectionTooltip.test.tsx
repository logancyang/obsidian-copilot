import { showNoteQuoteForm, showNoteSelectionTooltip } from "@/noteQuotes/NoteSelectionTooltip";
import type { QuoteContext } from "@/types/message";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { App } from "obsidian";

const ISSUE_1100 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1100";
const ANCHOR = { x: 40, y: 100, left: 40, top: 100, right: 40, bottom: 116, width: 0, height: 16 };

function show(
  actions: { onAdd: () => void; onQuickAsk?: () => void },
  noteEl = document.body,
  anchor = ANCHOR
) {
  let hide: () => void = () => {};
  act(() => {
    hide = showNoteSelectionTooltip(noteEl, {
      anchor: () => anchor as DOMRect,
      mount: (host) => createPluginRoot(host, {} as App),
      ...actions,
    });
  });
  return () => act(() => hide());
}

const QUOTE: QuoteContext = {
  id: "q1",
  sourceType: "note",
  quoted: true,
  content: "We ship the beta on Friday afternoon.",
  noteTitle: "Launch",
  notePath: "Plans/Launch.md",
  startLine: 5,
  endLine: 5,
};

function showForm(
  handlers: { onSubmit: (comment?: string) => void; onDelete: () => void },
  noteEl = document.body,
  quote = QUOTE
) {
  act(() => {
    showNoteQuoteForm(noteEl, {
      anchor: () => ANCHOR as DOMRect,
      mount: (host) => createPluginRoot(host, {} as App),
      quote,
      ...handlers,
    });
  });
}

describe("NoteSelectionTooltip", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    document.body.replaceChildren();
  });

  describe("showNoteSelectionTooltip()", () => {
    it(`offers Add to chat and Quick Ask, and Add to chat closes the tooltip before adding the selection (${ISSUE_1100})`, () => {
      const onAdd = jest.fn(() => {
        expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
      });
      const onQuickAsk = jest.fn();
      show({ onAdd, onQuickAsk });

      expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Add to chat",
        "Quick Ask",
      ]);
      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));

      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(onQuickAsk).not.toHaveBeenCalled();
      expect(document.body.querySelector(":scope > div")).toBeNull();
    });

    it(`closes the tooltip and opens Quick Ask from its button (${ISSUE_1100})`, () => {
      const onAdd = jest.fn();
      const onQuickAsk = jest.fn();
      show({ onAdd, onQuickAsk });

      fireEvent.click(screen.getByRole("button", { name: "Quick Ask" }));

      expect(onQuickAsk).toHaveBeenCalledTimes(1);
      expect(onAdd).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
    });

    it(`offers only Add to chat where Quick Ask cannot run (${ISSUE_1100})`, () => {
      show({ onAdd: jest.fn() });

      expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Add to chat",
      ]);
    });

    it.each([
      ["typing", () => fireEvent.keyDown(document.body, { key: "a" })],
      ["scrolling the note", () => fireEvent.scroll(document.body)],
      ["clicking outside it", () => fireEvent.pointerDown(document.body)],
    ])(`closes without acting on %s (${ISSUE_1100})`, (_trigger, dispatch) => {
      jest.useFakeTimers();
      const onAdd = jest.fn();
      show({ onAdd });
      act(() => jest.runOnlyPendingTimers());

      act(() => {
        dispatch();
      });
      jest.useRealTimers();

      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
      expect(document.body.querySelector(":scope > div")).toBeNull();
      expect(onAdd).not.toHaveBeenCalled();
    });

    it(`stays open while something outside the note scrolls, such as a streaming chat reply (${ISSUE_1100})`, () => {
      const noteEl = document.body.createDiv();
      const noteScroller = noteEl.createDiv();
      const chatTranscript = document.body.createDiv();
      show({ onAdd: jest.fn() }, noteEl);

      fireEvent.scroll(chatTranscript);
      expect(screen.getByRole("button", { name: "Add to chat" })).toBeTruthy();
      fireEvent.scroll(noteScroller);

      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
    });

    it(`shifts right to stay inside the note view when the selection ends at the text column's left edge (${ISSUE_1100})`, async () => {
      const pillWidth = 200;
      jest.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        return this.hasAttribute("data-radix-popper-content-wrapper") ? pillWidth : 0;
      });
      jest.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1024);
      jest.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);
      const noteEl = document.body.createDiv();
      const noteBox = { x: 300, y: 0, left: 300, top: 0, right: 900, bottom: 800 };
      jest
        .spyOn(noteEl, "getBoundingClientRect")
        .mockReturnValue({ ...noteBox, width: 600, height: 800 } as DOMRect);
      const textColumnStart = 320;
      show({ onAdd: jest.fn() }, noteEl, {
        ...ANCHOR,
        x: textColumnStart,
        left: textColumnStart,
        right: textColumnStart,
      });

      const wrapper = document.body.querySelector<HTMLElement>(
        "[data-radix-popper-content-wrapper]"
      );
      await waitFor(() => expect(wrapper?.style.transform).toMatch(/^translate\(308px, /));
    });

    it(`closes when asked, as when a new selection replaces it, and a second close does nothing (${ISSUE_1100})`, () => {
      const hide = show({ onAdd: jest.fn() });

      hide();
      expect(screen.queryByRole("button", { name: "Add to chat" })).toBeNull();
      expect(() => hide()).not.toThrow();
      expect(document.body.querySelector(":scope > div")).toBeNull();
    });
  });

  describe("showNoteQuoteForm()", () => {
    it(`opens the quote's comment form over the note with focus in it, and Save hands over the comment and closes it (${ISSUE_1100})`, async () => {
      const onSubmit = jest.fn();
      showForm({ onSubmit, onDelete: jest.fn() });

      const box = screen.getByRole("textbox", { name: "Comment" });
      const save = screen.getByRole("button", { name: "Save" });
      expect(screen.getByText(QUOTE.content)).toBeTruthy();
      await waitFor(() => expect(document.activeElement).toBe(box));
      fireEvent.change(box, { target: { value: "Move this to Tuesday" } });
      fireEvent.keyDown(box, { key: "a" });
      expect(box.isConnected).toBe(true);
      fireEvent.click(save);

      expect(onSubmit).toHaveBeenCalledWith("Move this to Tuesday");
      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
      expect(document.body.querySelector(":scope > div")).toBeNull();
    });

    it(`moves with its passage when the layout shifts, as when opening the chat sidebar narrows the note (${ISSUE_1100})`, async () => {
      jest.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1024);
      jest.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);
      const noteEl = document.body.createDiv();
      jest.spyOn(noteEl, "getBoundingClientRect").mockReturnValue({
        ...ANCHOR,
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 1024,
        bottom: 800,
        width: 1024,
        height: 800,
      } as DOMRect);
      let passageEnd = {
        ...ANCHOR,
        x: 500,
        left: 500,
        right: 500,
        top: 300,
        y: 300,
        bottom: 316,
      } as DOMRect;
      act(() => {
        showNoteQuoteForm(noteEl, {
          anchor: () => passageEnd,
          mount: (host) => createPluginRoot(host, {} as App),
          quote: QUOTE,
          onSubmit: jest.fn(),
          onDelete: jest.fn(),
        });
      });
      const wrapper = document.body.querySelector<HTMLElement>(
        "[data-radix-popper-content-wrapper]"
      );
      await waitFor(() => expect(wrapper?.style.transform).toMatch(/^translate\(500px, /));

      passageEnd = { ...passageEnd, x: 380, left: 380, right: 380 };
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });

      await waitFor(() => expect(wrapper?.style.transform).toMatch(/^translate\(380px, /));
    });

    it(`starts from the comment the quote already has (${ISSUE_1100})`, () => {
      showForm({ onSubmit: jest.fn(), onDelete: jest.fn() }, document.body, {
        ...QUOTE,
        comment: "Check with finance",
      });

      expect(screen.getByRole("textbox", { name: "Comment" })).toHaveProperty(
        "value",
        "Check with finance"
      );
    });

    it(`hands over Delete and closes (${ISSUE_1100})`, () => {
      const onDelete = jest.fn();
      const onSubmit = jest.fn();
      showForm({ onSubmit, onDelete });

      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      expect(onDelete).toHaveBeenCalledTimes(1);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
    });

    it.each([
      [
        "Escape",
        () =>
          fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), { key: "Escape" }),
      ],
      ["clicking outside it", () => fireEvent.pointerDown(document.body)],
      ["scrolling the note away from its passage", () => fireEvent.scroll(document.body)],
    ])(`closes without changing the quote on %s (${ISSUE_1100})`, (_trigger, dispatch) => {
      jest.useFakeTimers();
      const onSubmit = jest.fn();
      const onDelete = jest.fn();
      showForm({ onSubmit, onDelete });
      act(() => jest.runOnlyPendingTimers());

      act(() => {
        dispatch();
      });
      jest.useRealTimers();

      expect(screen.queryByRole("textbox", { name: "Comment" })).toBeNull();
      expect(document.body.querySelector(":scope > div")).toBeNull();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(onDelete).not.toHaveBeenCalled();
    });
  });
});
