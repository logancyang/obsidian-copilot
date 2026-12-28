import { ChatProjectTag } from "@/agentMode/ui/ChatProjectTag";
import {
  CopilotSearchDialog,
  type CopilotSearchDialogProps,
  type CopilotSearchEntry,
  type CopilotSearchGroup,
  type CopilotSearchRow,
  CopilotSearchSetupDialog,
  NoteScore,
} from "@/miyo/ui/CopilotSearchDialog";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ROWS: readonly CopilotSearchRow[] = [
  {
    id: "Meetings/Meeting with Kowalczyk.md",
    name: "Meeting with Kowalczyk",
    badge: null,
    folder: "Meetings",
    score: { percent: 86, tone: "strong" },
  },
  {
    id: "Docs/Q3 freight invoices.pdf",
    name: "Q3 freight invoices",
    badge: "PDF",
    folder: "Docs",
    score: { percent: 66, tone: "possible" },
  },
  { id: "Inbox.md", name: "Inbox", badge: null, folder: "", score: null },
];

function renderDialog(overrides: Partial<CopilotSearchDialogProps> = {}) {
  const props: CopilotSearchDialogProps = {
    query: "kowalczyk",
    placeholder: "Search notes by meaning...",
    rows: ROWS,
    heading: null,
    activeIndex: 0,
    loading: false,
    emptyText: "Type what the note is about.",
    modKey: "Ctrl",
    mountPreview: null,
    onQueryChange: jest.fn(),
    onClear: jest.fn(),
    onHighlight: jest.fn(),
    onChoose: jest.fn(),
    ...overrides,
  };
  const view = render(<CopilotSearchDialog {...props} />);
  return {
    ...props,
    rerender: (changes: Partial<CopilotSearchDialogProps>) =>
      view.rerender(<CopilotSearchDialog {...props} {...changes} />),
  };
}

function rowLines(option: HTMLElement): string[][] {
  return [...option.children].map((line) =>
    line.childElementCount === 0
      ? [line.textContent ?? ""]
      : [...line.children].map((part) => part.textContent ?? "")
  );
}

const HOME_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1142";

const CHAT: CopilotSearchEntry = {
  id: "Chats/launch.md",
  icon: <span data-testid="maya-face" />,
  title: "Launch email draft",
  project: "Fall launch",
  archived: true,
  time: "3d",
  meta: "Maya · 3 days ago",
  body: "Here is a tighter draft of the launch email.",
  run: jest.fn(),
};
const NEW_CHAT: CopilotSearchEntry = {
  id: "new-chat",
  icon: null,
  title: "New chat",
  project: null,
  archived: false,
  time: null,
  meta: "Action",
  body: "Starts a chat with Maya in Fall launch.",
  run: jest.fn(),
};
const GROUPS: readonly CopilotSearchGroup[] = [
  { heading: "Notes", content: { notes: ROWS.slice(0, 2) } },
  { heading: "Chats", content: { entries: [CHAT] } },
  { heading: "Actions", content: { entries: [NEW_CHAT] } },
];

describe("CopilotSearchDialog", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
  });

  describe("NoteScore()", () => {
    it("renders strong scores in green, possible matches in yellow and weak scores in muted text", () => {
      render(
        <>
          <NoteScore percent={91} tone="strong" />
          <NoteScore percent={62} tone="possible" />
          <NoteScore percent={30} tone="weak" />
        </>
      );

      const [strong, possible, weak] = ["91%", "62%", "30%"].map((text) => screen.getByText(text));
      expect(strong.classList.contains("tw-text-success")).toBe(true);
      expect(possible.classList.contains("tw-text-[color:var(--color-yellow)]")).toBe(true);
      expect(weak.classList.contains("tw-text-muted")).toBe(true);
    });
  });

  describe("CopilotSearchDialog()", () => {
    it("shows each result as its name, a type badge for files that are not Markdown notes and the AI score, over its folder, with no snippet (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", () => {
      renderDialog();

      expect(screen.getAllByRole("option").map(rowLines)).toEqual([
        [["Meeting with Kowalczyk", "86%"], ["Meetings"]],
        [["Q3 freight invoices", "PDF", "66%"], ["Docs"]],
        [["Inbox"]],
      ]);
    });

    it("marks the highlighted row as the selected option of a labelled search combobox", () => {
      renderDialog({ activeIndex: 1 });

      const input = screen.getByRole("combobox", { name: "Copilot search" });
      const selected = screen.getByRole("option", { selected: true });
      expect(selected.textContent).toContain("Q3 freight invoices");
      expect(input.getAttribute("aria-activedescendant")).toBe(selected.id);
      expect(input.getAttribute("aria-controls")).toBe(screen.getByRole("listbox").id);
    });

    it("names the result list Copilot search, not the typed query that a list labelled by the search box would read out", () => {
      renderDialog({ query: "kowalczyk" });

      const labelId = screen.getByRole("listbox").getAttribute("aria-labelledby") ?? "";
      expect(document.getElementById(labelId)?.textContent).toBe("Copilot search");
    });

    it("shows the heading above the rows and names the list by it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", () => {
      renderDialog({ query: "", heading: "Recently edited" });

      const list = screen.getByRole("listbox", { name: "Recently edited" });
      expect(list.previousElementSibling?.textContent).toBe("Recently edited");
      expect(within(list).getAllByRole("option")).toHaveLength(3);
    });

    it("shows no heading over an empty list, only the empty text", () => {
      renderDialog({ query: "", rows: [], heading: "Recently edited" });

      expect(screen.queryByText("Recently edited")).toBeNull();
      expect(screen.getByRole("listbox", { name: "Copilot search" }).textContent).toBe(
        "Type what the note is about."
      );
    });

    it("scrolls the list just enough to keep the highlighted row in view as the highlight moves", () => {
      const { rerender } = renderDialog({ activeIndex: 0 });
      jest.mocked(Element.prototype.scrollIntoView).mockClear();

      rerender({ activeIndex: 2 });

      const scrolled = jest.mocked(Element.prototype.scrollIntoView).mock.contexts;
      expect(scrolled).toEqual([screen.getByRole("option", { selected: true })]);
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    });

    it("scrolls the list back to its top, heading included, when the highlight returns to the first row (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", () => {
      const { rerender } = renderDialog({ query: "", heading: "Recently edited", activeIndex: 2 });
      const scroller = screen.getByRole("listbox").parentElement as HTMLElement;
      scroller.scrollTop = 48;

      rerender({ activeIndex: 0 });

      expect(scroller.scrollTop).toBe(0);
    });

    it("scrolls back to the top when new rows replace the list with the highlight still on the first row, but not when the same rows render again (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", () => {
      const { rerender } = renderDialog({ activeIndex: 0 });
      const scroller = screen.getByRole("listbox").parentElement as HTMLElement;
      scroller.scrollTop = 48;

      rerender({ loading: true });
      expect(scroller.scrollTop).toBe(48);
      rerender({ rows: [ROWS[2], ROWS[0]], loading: false });

      expect(scroller.scrollTop).toBe(0);
    });

    it("mounts the highlighted result's preview into the pane beside the list, and unmounts it when the preview changes", () => {
      const unmount = jest.fn();
      const mountPreview = jest.fn((pane: HTMLElement) => {
        pane.createEl("p", { text: "Preview of the highlighted note" });
        return unmount;
      });
      const { rerender } = renderDialog({ mountPreview });

      expect(screen.queryByText("Preview of the highlighted note")).not.toBeNull();
      rerender({ mountPreview: null });

      expect(unmount).toHaveBeenCalledTimes(1);
      expect(mountPreview).toHaveBeenCalledTimes(1);
    });

    it("reports what the user types", () => {
      const { onQueryChange } = renderDialog({ query: "" });

      fireEvent.change(screen.getByRole("combobox"), { target: { value: "freight" } });

      expect(onQueryChange).toHaveBeenCalledWith("freight");
    });

    it("highlights the row under the moving pointer and chooses the row that is clicked", () => {
      const { onHighlight, onChoose } = renderDialog();
      const [, pdf] = screen.getAllByRole("option");

      fireEvent.mouseMove(pdf);
      fireEvent.click(pdf, { metaKey: true });

      expect(onHighlight).toHaveBeenCalledWith(1);
      expect(onChoose).toHaveBeenCalledWith(1, expect.objectContaining({ metaKey: true }));
    });

    it("does not report the highlighted row again when the pointer moves within it", () => {
      const { onHighlight } = renderDialog({ activeIndex: 0 });

      fireEvent.mouseMove(screen.getAllByRole("option")[0]);

      expect(onHighlight).not.toHaveBeenCalled();
    });

    it("shows the empty text and no options when there are no rows", () => {
      renderDialog({ rows: [], emptyText: "No matching notes." });

      expect(screen.queryAllByRole("option")).toHaveLength(0);
      expect(screen.queryByText("No matching notes.")).not.toBeNull();
      expect(screen.getByRole("combobox").hasAttribute("aria-activedescendant")).toBe(false);
    });

    it("while loading, keeps the previous rows dimmed and busy and shows a spinner in the clear button that still clears (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", () => {
      const { onClear } = renderDialog({ loading: true });

      const list = screen.getByRole("listbox");
      expect(list.getAttribute("aria-busy")).toBe("true");
      expect(list.classList.contains("tw-opacity-60")).toBe(true);
      expect(within(list).getAllByRole("option")).toHaveLength(3);
      const clear = screen.getByRole("button", { name: "Clear search" });
      expect(clear.querySelector(".tw-animate-spin")).not.toBeNull();
      fireEvent.click(clear);
      expect(onClear).toHaveBeenCalled();
    });

    it("puts the cursor back in the search box after the clear button is clicked, so the next query can be typed at once", () => {
      renderDialog();
      const clear = screen.getByRole("button", { name: "Clear search" });
      clear.focus();

      fireEvent.click(clear);

      expect(document.activeElement).toBe(screen.getByRole("combobox"));
    });

    it("keeps the clear button out of the Tab order, so Tab never parks focus where Enter would open the highlighted row instead of clearing", () => {
      renderDialog();

      expect(screen.getByRole("button", { name: "Clear search" }).tabIndex).toBe(-1);
    });

    it("shows the clear button without a spinner and marks the list not busy once loaded", () => {
      renderDialog();
      expect(
        screen.getByRole("button", { name: "Clear search" }).querySelector(".tw-animate-spin")
      ).toBeNull();
      expect(screen.getByRole("listbox").getAttribute("aria-busy")).toBe("false");
    });

    it("shows no clear button while the box is empty and nothing loads", () => {
      renderDialog({ query: "", rows: [] });

      expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    });

    it(`shows each group under its heading and numbers the options across groups in list order, so the highlight and the pointer reach every row (${HOME_ISSUE})`, () => {
      const { onHighlight } = renderDialog({ groups: GROUPS, activeIndex: 2 });

      const groups = screen.getAllByRole("group");
      expect(groups.map((group) => group.firstElementChild?.textContent)).toEqual([
        "Notes",
        "Chats",
        "Actions",
      ]);
      expect(screen.getByRole("group", { name: "Chats" })).toBe(groups[1]);
      const options = screen.getAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Meeting with Kowalczyk86%Meetings",
        "Q3 freight invoicesPDF66%Docs",
        "Launch email draftFall launchArchived3d",
        "New chat",
      ]);
      expect(screen.getByRole("option", { selected: true })).toBe(options[2]);
      fireEvent.mouseMove(options[3]);
      expect(onHighlight).toHaveBeenCalledWith(3);
    });

    it(`draws the first 50 options of a long list, 50 more each time the list is scrolled to its end and every option up to the highlighted one, and starts again from 50 for a new list, so thousands of matching chats never stall the window (${HOME_ISSUE})`, () => {
      const chats = Array.from({ length: 120 }, (_, index) => ({
        ...CHAT,
        id: `Chats/${index}.md`,
        title: `Chat ${index}`,
      }));
      const long: readonly CopilotSearchGroup[] = [
        { heading: "Chats", content: { entries: chats } },
        { heading: "Actions", content: { entries: [NEW_CHAT] } },
      ];
      const { rerender } = renderDialog({ groups: long, rows: [], activeIndex: 0 });
      const scroller = screen.getByRole("listbox").parentElement as HTMLElement;
      expect(screen.getAllByRole("option")).toHaveLength(50);
      expect(screen.queryByRole("group", { name: "Actions" })).toBeNull();

      fireEvent.scroll(scroller);
      expect(screen.getAllByRole("option")).toHaveLength(100);

      rerender({ groups: long, rows: [], activeIndex: 120 });
      expect(screen.getAllByRole("option")).toHaveLength(121);
      expect(screen.getByRole("option", { selected: true }).textContent).toBe("New chat");

      rerender({ groups: [...long], rows: [], activeIndex: 0 });
      expect(screen.getAllByRole("option")).toHaveLength(50);
    });

    it(`scrolls the grouped list back to its top when a new list replaces it, and leaves the scroll alone while the same list renders again (${HOME_ISSUE})`, () => {
      const { rerender } = renderDialog({ groups: GROUPS, rows: [], activeIndex: 0 });
      const scroller = screen.getByRole("listbox").parentElement as HTMLElement;
      scroller.scrollTop = 48;

      rerender({ groups: GROUPS, rows: [], activeIndex: 0, loading: true });
      expect(scroller.scrollTop).toBe(48);
      rerender({ groups: [...GROUPS], rows: [], activeIndex: 0 });

      expect(scroller.scrollTop).toBe(0);
    });

    it(`shows a group with no heading as its rows alone, as a single type lists them (${HOME_ISSUE})`, () => {
      renderDialog({ groups: [{ heading: null, content: { entries: [CHAT, NEW_CHAT] } }] });

      const group = screen.getByRole("group");
      expect([...group.children].map((line) => line.getAttribute("role"))).toEqual([
        "option",
        "option",
      ]);
      expect(group.hasAttribute("aria-labelledby")).toBe(false);
    });

    it(`shows an entry's subtitle on a second, faint line under its title, as a teammate's row shows its description (${HOME_ISSUE})`, () => {
      const coco = {
        ...NEW_CHAT,
        id: "teammate:coco",
        title: "Coco",
        subtitle: "Writes launch posts",
      };
      renderDialog({ groups: [{ heading: null, content: { entries: [coco] } }] });

      const subtitle = screen.getByText("Writes launch posts");
      expect(subtitle.className).toContain("tw-text-faint");
      expect(subtitle.previousElementSibling?.textContent).toBe("Coco");
    });

    it(`shows a chat or action as its icon, its title, then its project in the tag the home's chat card shows, and its time at the end of the row (${HOME_ISSUE})`, () => {
      renderDialog({ groups: GROUPS });

      const chat = screen.getAllByRole("option")[2];
      expect(within(chat).getByTestId("maya-face")).toBeTruthy();
      expect(within(chat).getByText("Fall launch").parentElement?.outerHTML).toBe(
        render(<ChatProjectTag name="Fall launch" />).container.innerHTML
      );
      expect(within(chat).getByText("3d").className).toContain("tw-ml-auto");
    });

    it(`marks an archived chat with a small, faded archive icon beside its time that screen readers read as Archived, instead of a badge (${HOME_ISSUE})`, () => {
      renderDialog({ groups: GROUPS });

      const [, , archivedChat, action] = screen.getAllByRole("option");
      const name = within(archivedChat).getByText("Archived");
      const marker = name.parentElement as HTMLElement;
      expect(name.className).toBe("tw-sr-only");
      expect(marker.querySelector("svg")?.classList).toContain("lucide-archive");
      expect(marker.className).toContain("tw-text-faint");
      expect(marker.parentElement).toBe(within(archivedChat).getByText("3d"));
      expect(within(action).queryByText("Archived")).toBeNull();
    });

    it(`shows a group's message as one line under its heading, with no options (${HOME_ISSUE})`, () => {
      const unavailable = "Miyo is unavailable. Open Miyo, then search again.";
      renderDialog({ groups: [{ heading: "Notes", content: { message: unavailable } }] });

      expect(screen.getByRole("group", { name: "Notes" }).textContent).toBe(`Notes${unavailable}`);
      expect(screen.queryAllByRole("option")).toHaveLength(0);
    });

    it(`shows the empty text as one line, with no heading and no options, when no group is left to show (${HOME_ISSUE})`, () => {
      renderDialog({ groups: [], rows: [], emptyText: "No results." });

      expect(screen.queryAllByRole("group")).toHaveLength(0);
      expect(screen.getByRole("listbox").textContent).toBe("No results.");
      expect(screen.getByRole("combobox").getAttribute("aria-expanded")).toBe("false");
    });

    it(`previews the highlighted chat or action beside the list as its title, a line saying what it is, and its text (${HOME_ISSUE})`, () => {
      renderDialog({ groups: GROUPS, previewEntry: CHAT });

      const preview = screen.getByRole("listbox").parentElement?.nextElementSibling;
      expect(preview?.textContent).toBe(
        "Launch email draftMaya · 3 days agoHere is a tighter draft of the launch email."
      );
      expect(within(preview as HTMLElement).getByTestId("maya-face")).toBeTruthy();
    });

    it(`shows a faded body in the preview, as for a chat with no saved last message (${HOME_ISSUE})`, () => {
      const older = { ...CHAT, body: "No preview for this chat.", bodyFaded: true };
      const { rerender } = renderDialog({ groups: GROUPS, previewEntry: older });
      expect(screen.getByText("No preview for this chat.").className).toContain("tw-text-faint");

      rerender({ groups: GROUPS, previewEntry: CHAT });

      expect(
        screen.getByText("Here is a tighter draft of the launch email.").className
      ).not.toContain("tw-text-faint");
    });

    it("lists the keys for navigating, opening, opening in a new tab with the given modifier key, and dismissing", () => {
      renderDialog({ modKey: "⌘" });

      expect(screen.getByText("to navigate").textContent).toBe("↑↓ to navigate");
      expect(screen.getByText("to open").textContent).toBe("↵ to open");
      expect(screen.getByText("to open in new tab").textContent).toBe("⌘↵ to open in new tab");
      expect(screen.getByText("to dismiss").textContent).toBe("esc to dismiss");
    });

    it(`shows no row of key hints on the new home's window, which offers its row of types instead (${HOME_ISSUE})`, () => {
      renderDialog({ groups: GROUPS, type: "all", onTypeChange: jest.fn() });

      expect(screen.queryByText("to navigate")).toBeNull();
      expect(screen.queryByText("to dismiss")).toBeNull();
    });

    it(`shows the types All, Notes, Chats, Actions, Teammates and Projects under the search box, with the picked one checked, and no row of types without a type (${HOME_ISSUE})`, () => {
      const { rerender } = renderDialog({ groups: GROUPS, type: "chats", onTypeChange: jest.fn() });

      const types = screen.getByRole("radiogroup", { name: "Search in" });
      expect(
        within(types)
          .getAllByRole("radio")
          .map((radio) => radio.textContent)
      ).toEqual(["All", "Notes", "Chats", "Actions", "Teammates", "Projects"]);
      expect(within(types).getByRole("radio", { checked: true }).textContent).toBe("Chats");
      rerender({ groups: undefined, type: undefined, onTypeChange: undefined });
      expect(screen.queryByRole("radiogroup")).toBeNull();
    });

    it("offers Turn on AI boost beside the Notes results in All, away from the tabs and Clear search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", () => {
      const onClick = jest.fn();
      renderDialog({
        groups: GROUPS,
        type: "all",
        onTypeChange: jest.fn(),
        boost: { enabled: false, onClick },
      });
      const notes = within(screen.getByRole("group", { name: "Notes" }));
      const off = notes.getByRole("button", { name: "Turn on AI boost", pressed: false });
      expect(notes.getByText("Notes").nextElementSibling).toBe(off);
      expect(screen.getByRole("button", { name: "Clear search" }).nextElementSibling).toBeNull();
      fireEvent.click(off);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("keeps the Notes toggle outside the scrolling results even with no matches (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", () => {
      const onClick = jest.fn();
      renderDialog({
        type: "notes",
        groups: [],
        onTypeChange: jest.fn(),
        boost: { enabled: true, onClick },
      });
      const toggle = screen.getByRole("button", { name: "AI boost", pressed: true });
      expect(screen.getByRole("radiogroup").contains(toggle)).toBe(false);
      expect(screen.getByRole("listbox").parentElement?.contains(toggle)).toBe(false);
      fireEvent.click(toggle);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("leaves recents and chat-only results free of note controls in All (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", () => {
      const { rerender } = renderDialog({
        type: "all",
        query: "",
        onTypeChange: jest.fn(),
        boost: { enabled: false, onClick: jest.fn() },
        groups: [
          { heading: "Recently edited", content: { notes: ROWS } },
          { heading: "Recent chats", content: { entries: [CHAT] } },
        ],
      });
      expect(screen.queryByText(/AI boost/)).toBeNull();
      rerender({ query: "launch", heading: "Recently edited", loading: true });
      expect(screen.queryByText(/AI boost/)).toBeNull();
      rerender({ query: "launch", groups: [GROUPS[1]] });
      expect(screen.queryByText(/AI boost/)).toBeNull();
    });

    it("pairs boost with the Notes label on mobile without taking space from the search field (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", () => {
      renderDialog({ boost: { enabled: false, onClick: jest.fn() } });
      expect(screen.getByText("Notes").nextElementSibling).toBe(
        screen.getByRole("button", { name: "Turn on AI boost" })
      );
    });

    it(`reports a clicked type and keeps the cursor in the search box, so the typed words stay ready for more typing (${HOME_ISSUE})`, () => {
      const onTypeChange = jest.fn();
      renderDialog({ groups: GROUPS, type: "all", onTypeChange });
      const notes = screen.getByRole("radio", { name: "Notes" });

      expect(fireEvent.mouseDown(notes)).toBe(false);
      fireEvent.click(notes);

      expect(onTypeChange).toHaveBeenCalledWith("notes");
    });

    it(`puts only the picked type in the Tab order and picks the type beside it with the Left and Right arrow keys, wrapping at either end (${HOME_ISSUE})`, () => {
      const onTypeChange = jest.fn();
      renderDialog({ groups: GROUPS, type: "all", onTypeChange });
      const radios = screen.getAllByRole("radio");
      expect(radios.map((radio) => radio.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);

      fireEvent.keyDown(radios[0], { key: "ArrowRight" });
      expect(onTypeChange).toHaveBeenLastCalledWith("notes");
      expect(document.activeElement).toBe(radios[1]);
      fireEvent.keyDown(radios[0], { key: "ArrowLeft" });
      expect(onTypeChange).toHaveBeenLastCalledWith("projects");
      expect(document.activeElement).toBe(radios[5]);
      fireEvent.keyDown(radios[0], { key: "ArrowDown" });
      expect(onTypeChange).toHaveBeenCalledTimes(2);
    });
  });

  describe("CopilotSearchSetupDialog()", () => {
    const SETUP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1113";

    it(`keeps search disabled and offers remote Miyo setup on mobile (${SETUP_ISSUE})`, () => {
      const onSetUp = jest.fn();
      render(
        <CopilotSearchSetupDialog placeholder="Search notes by meaning..." onSetUp={onSetUp} />
      );
      const input = screen.getByRole("textbox", { name: "Copilot search" });
      expect((input as HTMLInputElement).disabled).toBe(true);
      expect(input.getAttribute("placeholder")).toBe("Search notes by meaning...");
      expect(screen.queryByRole("link", { name: "Download Miyo" })).toBeNull();
      expect(screen.queryByRole("listbox")).toBeNull();
      expect(screen.queryByText("to open")).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: "Set up Miyo to search notes by meaning" })
      );
      expect(onSetUp).toHaveBeenCalledTimes(1);
    });
  });
});
