import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RecentChatCard, type RecentChatCardProps } from "@/agentMode/ui/RecentChatCard";
import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { fixedSelection, inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppContext } from "@/context";
import { App } from "obsidian";
import type { ChatReply } from "@/agentMode/session/types";
import { ConfirmModal } from "@/components/modals/ConfirmModal";

const mockDialogCloses: Array<() => void> = [];
jest.mock("@/agentMode/ui/RenameChatModal", () => ({
  RenameChatModal: jest.fn((_app, _title, _onRename, onClosed?: () => void) => {
    if (onClosed) mockDialogCloses.push(onClosed);
    return { open: jest.fn() };
  }),
}));
jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: jest.fn((...args: unknown[]) => {
    const onCancel = args[6] as (() => void) | undefined;
    if (onCancel) mockDialogCloses.push(onCancel);
    return { open: jest.fn() };
  }),
}));

const MINUTE = 60_000;
const ISSUE_1064 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1064";
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const ISSUE_1140 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1140";
const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";
const ISSUE_1161 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1161";

function chat(overrides: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id: "Copilot/Chats/q4-reading-list.md",
    title: "Q4 reading list",
    createdAt: new Date(Date.now() - 60 * MINUTE),
    lastAccessedAt: new Date(Date.now() - 30 * MINUTE),
    backendId: "claude",
    unread: true,
    lastReplyAt: Date.now() - 5 * MINUTE,
    reply: { kind: "reply", text: "I grouped the 14 papers into four themes.", images: [] },
    ...overrides,
  };
}

function reply(overrides: Partial<ChatReply>): ChatReply {
  return { kind: "reply", text: "", images: [], ...overrides };
}

function card(props: Partial<RecentChatCardProps> = {}): React.ReactElement {
  return (
    <RecentChatCard
      item={chat()}
      status="unread"
      resolveImageSrc={(image) => `app://vault/${image}`}
      onOpen={jest.fn()}
      onOpenFile={jest.fn()}
      onArchive={jest.fn()}
      actions={inertChatActions()}
      isNoteBacked
      isSessionOpen={false}
      selection={fixedSelection()}
      {...props}
    />
  );
}

const APP = new App();

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppContext.Provider value={APP}>
      <TooltipProvider>{children}</TooltipProvider>
    </AppContext.Provider>
  );
}

function renderCard(props: Partial<RecentChatCardProps> = {}) {
  const handlers = {
    onOpen: jest.fn(),
    onOpenFile: jest.fn(),
    onMarkRead: jest.fn(),
    onArchive: jest.fn(),
  };
  const view = render(card({ ...handlers, ...props }), { wrapper: Providers });
  return {
    ...view,
    ...handlers,
    rerender: (next: Partial<RecentChatCardProps>) => view.rerender(card(next)),
  };
}

function openCard(): HTMLElement {
  return screen.getByRole("button", { name: /Q4 reading list/ });
}

function description(element: HTMLElement): string | null | undefined {
  const id = element.getAttribute("aria-describedby");
  return id ? element.ownerDocument.getElementById(id)?.textContent : null;
}

function headerLine(): HTMLElement {
  return openCard().children[1].firstElementChild as HTMLElement;
}

function menuEntries(): string[] {
  return within(screen.getByRole("menu"))
    .getAllByRole("menuitem")
    .map((item) => item.textContent ?? "");
}

describe("RecentChatCard", () => {
  beforeEach(() => installRadixMenuPolyfills());

  describe("RecentChatCard()", () => {
    it(`leads with the chat's title and shows a teammate chat's face, naming the teammate only in the card that pointing at the face opens and in the chat button's description for keyboard and screen reader users (${ISSUE_1134})`, async () => {
      const { container } = renderCard({
        teammate: { name: "Maya", faceSrc: "app://faces/maya", title: "Research partner" },
      });

      expect(headerLine().textContent?.startsWith("Q4 reading list")).toBe(true);
      expect(container.querySelector("img[src='app://faces/maya']")).not.toBeNull();
      expect(openCard().textContent).not.toContain("Maya");
      expect(description(openCard())).toBe("Maya");

      fireEvent.focus(container.querySelector("img[src='app://faces/maya']")!.parentElement!);
      const identity = await screen.findByRole("tooltip");
      expect(identity.textContent).toBe("MayaResearch partner");
    });

    it(`shows the chat's agent icon as the face of a Copilot chat, and names Copilot in its identity card and the chat button's description (${ISSUE_1134})`, async () => {
      const CodexIcon = chatBackendIcon({ backendId: "codex" });
      const expectedIcon = render(<CodexIcon className="tw-size-4" />).container.innerHTML;

      const { container } = renderCard({ item: chat({ backendId: "codex" }) });

      const face = container.querySelector("button span[aria-hidden='true']")!;
      expect(face.innerHTML).toBe(expectedIcon);
      expect(container.querySelector("img")).toBeNull();
      expect(description(openCard())).toBe("Copilot");
      fireEvent.focus(face.parentElement!);
      expect((await screen.findByRole("tooltip")).textContent).toBe("Copilot");
    });

    it(`shows the project beside the title only when the caller passes a project name (${ISSUE_1134})`, () => {
      const { rerender } = renderCard({ projectName: "Travel" });
      expect(within(headerLine()).getByLabelText("Project: Travel").textContent).toBe("Travel");

      rerender({});
      expect(screen.queryByLabelText("Project: Travel")).toBeNull();
    });

    it(`marks a pinned chat with a pin badge on the top right corner of its face, a teammate's or the agent icon of a Copilot chat, never on the title line, and an unpinned chat with none (${ISSUE_1134})`, () => {
      const { rerender } = renderCard({
        item: chat({ pinnedAt: 1 }),
        projectName: "Travel",
        teammate: { name: "Leo", faceSrc: "app://leo.png" },
      });
      const badge = screen.getByText("Pinned").parentElement!;
      expect(openCard().firstElementChild!.contains(badge)).toBe(true);
      expect(badge.className.split(" ")).toEqual(
        expect.arrayContaining(["tw-absolute", "-tw-right-1", "-tw-top-1", "tw-rounded-full"])
      );
      expect(within(headerLine()).queryByText("Pinned")).toBeNull();
      expect(screen.getByRole("button", { name: /Pinned/ })).toBe(openCard());

      rerender({ item: chat({ pinnedAt: 1 }), projectName: "Travel" });
      expect(openCard().firstElementChild!.contains(screen.getByText("Pinned"))).toBe(true);

      rerender({});
      expect(screen.queryByText("Pinned")).toBeNull();
    });

    it(`shows a read chat's time of its last message, not of when it was last opened (${ISSUE_1134})`, () => {
      const { rerender } = renderCard({ status: "idle", item: chat({ unread: undefined }) });
      expect(screen.getByText("5m")).toBeTruthy();

      rerender({
        status: "idle",
        item: chat({ unread: undefined, lastMessageAt: Date.now() - 2 * MINUTE }),
      });
      expect(screen.getByText("2m")).toBeTruthy();

      rerender({
        status: "idle",
        item: chat({ unread: undefined, lastReplyAt: undefined, reply: undefined }),
      });
      expect(screen.getByText("1h")).toBeTruthy();
      expect(screen.queryByText("30m")).toBeNull();
    });

    it("shows a finished reply's text with no status label", () => {
      renderCard();

      expect(screen.getByText("I grouped the 14 papers into four themes.")).toBeTruthy();
      expect(screen.queryByText(/approval|ran into a problem/)).toBeNull();
    });

    it("shows nothing under the title line when the saved reply has no text, as after a stopped turn, or when no reply is saved", () => {
      const { rerender } = renderCard({
        item: chat({ reply: reply({ kind: "reply", text: "" }) }),
      });
      expect(headerLine().nextElementSibling).toBeNull();

      rerender({ item: chat({ reply: undefined }) });
      expect(headerLine().nextElementSibling).toBeNull();
    });

    it(`shows what a waiting chat asks the user to approve only while the chat still waits, and no request once the agent that asked has gone (${ISSUE_1134})`, () => {
      const item = chat({ reply: reply({ kind: "waiting", text: "Edit Travel/Lisbon.md" }) });
      const { rerender } = renderCard({ item, status: "waiting" });

      expect(screen.getByText("Waiting for your approval:")).toBeTruthy();
      expect(screen.getByText("Edit Travel/Lisbon.md")).toBeTruthy();

      rerender({ item, status: "unread" });
      expect(screen.queryByText("Waiting for your approval:")).toBeNull();
      expect(screen.queryByText("Edit Travel/Lisbon.md")).toBeNull();
    });

    it(`shows a failed reply's error as the agent reported it, without naming the teammate, whom the face already shows (${ISSUE_1134})`, () => {
      renderCard({
        teammate: { name: "Maya", faceSrc: "app://faces/maya" },
        item: chat({ reply: reply({ kind: "failed", text: "Request timed out after 45 s." }) }),
      });

      expect(screen.getByText("Ran into a problem:")).toBeTruthy();
      expect(screen.getByText("Request timed out after 45 s.")).toBeTruthy();
      expect(openCard().textContent).not.toContain("Maya");
    });
    it("shows up to three reply images, then a +N tile counting the rest", () => {
      const images = ["a.png", "b.png", "c.png", "d.png", "https://example.com/e.png"];
      renderCard({ item: chat({ reply: reply({ text: "Five charts.", images }) }) });

      expect(
        screen
          .getAllByRole("img", { name: "Image from the reply" })
          .map((img) => img.getAttribute("src"))
      ).toEqual(["app://vault/a.png", "app://vault/b.png", "app://vault/c.png"]);
      expect(screen.getByText("+2")).toBeTruthy();
      expect(screen.getByLabelText("2 more images")).toBeTruthy();
    });

    it("counts a single image past the first three as +1", () => {
      renderCard({
        item: chat({ reply: reply({ images: ["a.png", "b.png", "c.png", "d.png"] }) }),
      });

      expect(screen.getAllByRole("img", { name: "Image from the reply" })).toHaveLength(3);
      expect(screen.getByLabelText("1 more image").textContent).toBe("+1");
    });

    it("shows every image and no +N tile when the reply has three or fewer", () => {
      renderCard({ item: chat({ reply: reply({ images: ["a.png", "b.png", "c.png"] }) }) });

      expect(screen.getAllByRole("img", { name: "Image from the reply" })).toHaveLength(3);
      expect(screen.queryByText(/^\+\d+$/)).toBeNull();
    });

    it("leaves out images the resolver cannot find and counts +N from the rest, so a deleted image never shows as broken or leaves a gap (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      renderCard({
        item: chat({ reply: reply({ images: ["a.png", "gone.png", "b.png", "c.png", "d.png"] }) }),
        resolveImageSrc: (image: string) =>
          image === "gone.png" ? undefined : `app://vault/${image}`,
      });

      expect(
        screen
          .getAllByRole("img", { name: "Image from the reply" })
          .map((img) => img.getAttribute("src"))
      ).toEqual(["app://vault/a.png", "app://vault/b.png", "app://vault/c.png"]);
      expect(screen.getByLabelText("1 more image").textContent).toBe("+1");
    });

    it(`lists the files the chat changed since it was read as chips showing the note name without .md, with "new" inside the chip of a file it created, each named by its full path and a created one also by "new" (${ISSUE_1064})`, () => {
      renderCard({
        item: chat({
          changedFiles: [
            { path: "Launch/Plan.md", status: "created" },
            { path: "Maps/Diagram.canvas", status: "modified" },
          ],
        }),
      });

      const list = screen.getByRole("list", { name: "Files changed" });
      expect(Array.from(list.querySelectorAll("li"), (chip) => chip.textContent)).toEqual([
        "Plannew",
        "Diagram.canvas",
      ]);
      expect(screen.getByRole("button", { name: "Launch/Plan.md, new" }).textContent).toBe(
        "Plannew"
      );
      expect(screen.getByRole("button", { name: "Maps/Diagram.canvas" }).textContent).toBe(
        "Diagram.canvas"
      );
    });

    it(`shows the first two changed files, then a +N chip named for the number of files left (${ISSUE_1064})`, () => {
      const changedFiles = ["a.md", "b.md", "c.md", "d.md", "e.md"].map((path) => ({
        path,
        status: "modified" as const,
      }));

      renderCard({ item: chat({ changedFiles }) });

      const list = screen.getByRole("list", { name: "Files changed" });
      expect(Array.from(list.querySelectorAll("li"), (chip) => chip.textContent)).toEqual([
        "a",
        "b",
        "+3",
      ]);
      expect(screen.getByRole("img", { name: "3 more files" }).textContent).toBe("+3");
    });

    it(`counts a single file past the first two as +1 more file, and shows no +N chip for two files or fewer (${ISSUE_1064})`, () => {
      const files = (paths: string[]) =>
        paths.map((path) => ({ path, status: "modified" as const }));
      const { unmount } = renderCard({ item: chat({ changedFiles: files(["a", "b", "c"]) }) });
      expect(screen.getByRole("img", { name: "1 more file" }).textContent).toBe("+1");
      unmount();

      renderCard({ item: chat({ changedFiles: files(["a", "b"]) }) });
      expect(screen.getAllByRole("button", { name: /^[ab]$/ })).toHaveLength(2);
      expect(screen.queryByRole("img", { name: /more file/ })).toBeNull();
    });

    it(`shows no file list when the chat changed no files (${ISSUE_1064})`, () => {
      renderCard();

      expect(screen.queryByRole("list")).toBeNull();
    });

    it(`opens a changed file's full path on click without opening the chat or marking it read (${ISSUE_1064})`, () => {
      const { onOpen, onOpenFile, onMarkRead } = renderCard({
        item: chat({ changedFiles: [{ path: "Launch/Plan.md", status: "created" }] }),
      });

      fireEvent.click(screen.getByRole("button", { name: "Launch/Plan.md, new" }));

      expect(onOpenFile).toHaveBeenCalledWith("Launch/Plan.md");
      expect(onOpen).not.toHaveBeenCalled();
      expect(onMarkRead).not.toHaveBeenCalled();
    });

    it("opens the chat on click, and marks it read or archives it from the hover buttons without opening it", () => {
      const { onOpen, onMarkRead, onArchive } = renderCard();

      fireEvent.click(screen.getByText("Q4 reading list"));
      expect(onOpen).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");

      fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
      fireEvent.click(screen.getByRole("button", { name: "Archive chat" }));
      expect(onMarkRead).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(onArchive).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("offers Mark as done in place of Mark as read for a chat whose agent waits on the user, without opening it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      const onMarkDone = jest.fn();
      const { onOpen, onMarkRead } = renderCard({ onMarkDone, status: "waiting" });

      fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));

      expect(screen.queryByRole("button", { name: "Mark as read" })).toBeNull();
      expect(onMarkDone).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(onMarkRead).not.toHaveBeenCalled();
      expect(onOpen).not.toHaveBeenCalled();
      expect(headerLine().className).toContain("group-hover:tw-pr-20");
    });

    it(`selects the chat instead of opening it when the selection takes the click, as Shift-click and Cmd-click do (${ISSUE_1134})`, () => {
      const handleClick = jest.fn(() => true);
      const { onOpen } = renderCard({ selection: { ...fixedSelection(), handleClick } });

      fireEvent.click(openCard(), { shiftKey: true });

      expect(handleClick).toHaveBeenCalledWith(
        "Copilot/Chats/q4-reading-list.md",
        expect.objectContaining({ shiftKey: true })
      );
      expect(onOpen).not.toHaveBeenCalled();
    });

    it(`gives the hover buttons their own width in the header line and hides the time and status there while the card is pointed at or focused (${ISSUE_1134})`, () => {
      const { rerender } = renderCard();
      expect(headerLine().className).toContain("group-hover:tw-pr-20");
      expect(headerLine().className).toContain("group-focus-within:tw-pr-20");
      expect(headerLine().lastElementChild!.className).toContain("group-hover:tw-hidden");

      rerender({ onMarkRead: undefined });
      expect(headerLine().className).toContain("group-hover:tw-pr-[54px]");
    });

    it(`draws a one-line row in a short pane: a 20px face with its pin badge, the title and the time on a 30px line with no project, reply, images or changed files, keeping the hover buttons and the room they take (${ISSUE_1140})`, () => {
      renderCard({
        oneLine: true,
        status: "idle",
        projectName: "Travel",
        item: chat({
          unread: undefined,
          pinnedAt: 1,
          reply: reply({ text: "Five themes came up.", images: ["a.png"] }),
          changedFiles: [{ path: "Travel/Lisbon.md", status: "modified" }],
        }),
      });

      expect(openCard().className).toEqual(expect.stringMatching(/tw-flex .*tw-h-\[30px\]/));
      expect(openCard().querySelector(".tw-size-5")).not.toBeNull();
      expect(within(headerLine()).getByText("Q4 reading list").className).toContain(
        "tw-font-normal"
      );
      expect(openCard().firstElementChild!.contains(screen.getByText("Pinned"))).toBe(true);
      expect(screen.getByText("5m")).toBeTruthy();
      expect(headerLine().nextElementSibling).toBeNull();
      expect(screen.queryByLabelText("Project: Travel")).toBeNull();
      expect(screen.queryByText("Five themes came up.")).toBeNull();
      expect(screen.queryByRole("img", { name: "Image from the reply" })).toBeNull();
      expect(screen.queryByRole("list", { name: "Files changed" })).toBeNull();
      expect(headerLine().className).toContain("group-hover:tw-pr-20");
      expect(
        screen.getByRole("button", { name: "Archive chat" }).parentElement!.className
      ).toContain("tw-inset-y-0");
    });

    it(`ignores the second click of an Archive chat double-click and still accepts keyboard activation (${ISSUE_1134})`, () => {
      const { onArchive } = renderCard();
      const button = screen.getByRole("button", { name: "Archive chat" });
      fireEvent.click(button, { detail: 1 });
      fireEvent.click(button, { detail: 2 });
      expect(onArchive).toHaveBeenCalledTimes(1);
      fireEvent.click(button, { detail: 0 });
      expect(onArchive).toHaveBeenCalledTimes(2);
    });

    it(`on the home, offers Archive chat beside More actions on a row, after Mark as read on an unread card, archiving the chat without opening it, with the time giving way to their width while the row is pointed at or focused, and keeps Archive chat in the right-click menu (${ISSUE_1134})`, () => {
      const buttonNames = () =>
        within(screen.getByRole("button", { name: "More actions" }).parentElement!)
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label"));
      const { rerender, onArchive, onOpen } = renderCard({
        size: "home",
        oneLine: true,
        status: "idle",
        item: chat({ unread: undefined }),
        onMarkRead: undefined,
      });

      expect(buttonNames()).toEqual(["Archive chat", "More actions"]);
      expect(headerLine().className).toContain("group-hover:tw-pr-[54px]");
      expect(headerLine().className).toContain("group-focus-within:tw-pr-[54px]");
      expect(headerLine().lastElementChild!.className).toContain("group-hover:tw-hidden");
      fireEvent.click(screen.getByRole("button", { name: "Archive chat" }));
      expect(onArchive).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(onOpen).not.toHaveBeenCalled();

      rerender({ size: "home-short", oneLine: true, onMarkRead: jest.fn() });
      expect(buttonNames()).toEqual(["Mark as read", "Archive chat", "More actions"]);
      expect(headerLine().className).toContain("group-hover:tw-pr-20");

      fireEvent.contextMenu(openCard());
      expect(menuEntries()).toContain("Archive chat");
    });

    it(`on the home, keeps the project beside a one-line row's title, with the pin of a pinned chat on its face (${ISSUE_1146})`, () => {
      renderCard({
        size: "home",
        oneLine: true,
        projectName: "Travel",
        item: chat({ pinnedAt: 1 }),
      });

      expect(screen.getByLabelText("Project: Travel")).toBeTruthy();
      expect(openCard().firstElementChild!.contains(screen.getByText("Pinned"))).toBe(true);
    });

    it(`draws one 14px pin badge holding a 10px pin on every face, the card's 28px face and the 26px, 22px and 20px row faces, sized in pixels like the row faces so a larger font size never grows it over the face (${ISSUE_1134})`, () => {
      const badge = () => screen.getByText("Pinned").parentElement!;
      const pin = () => badge().querySelector("svg")!;
      const { rerender } = renderCard({ item: chat({ pinnedAt: 1 }) });
      expect(badge().className.split(" ")).toContain("tw-size-[14px]");
      expect(pin().getAttribute("class")!.split(" ")).toContain("tw-size-[10px]");

      for (const size of ["home", "home-short", "list"] as const) {
        rerender({ item: chat({ pinnedAt: 1 }), size, oneLine: true });
        expect(badge().className.split(" ")).toContain("tw-size-[14px]");
        expect(pin().getAttribute("class")!.split(" ")).toContain("tw-size-[10px]");
      }
    });

    it(`sets a card's title in 15px type and its reply in 14px, and a home row 44px tall with a 26px face and a 15px title, 36px with a 22px face and a 14px title in a short pane, where a list's row stays 30px (${ISSUE_1146})`, () => {
      const title = () => screen.getByText("Q4 reading list");
      const face = () => openCard().firstElementChild!.querySelector("[class*='tw-size-']")!;
      const { rerender } = renderCard();
      expect(title().className).toContain("tw-text-ui-medium");
      expect(screen.getByText(/grouped the 14 papers/).parentElement!.className).toContain(
        "tw-text-sm"
      );

      for (const [size, height, faceSize, titleSize] of [
        ["home", "tw-h-11", "tw-size-[26px]", "tw-text-ui-medium"],
        ["home-short", "tw-h-9", "tw-size-[22px]", "tw-text-sm"],
        ["list", "tw-h-[30px]", "tw-size-5", "tw-text-ui-small"],
      ] as const) {
        rerender({ size, oneLine: true });
        expect(openCard().className.split(" ")).toContain(height);
        expect(face().className.split(" ")).toContain(faceSize);
        expect(title().className.split(" ")).toContain(titleSize);
      }
    });

    it(`keeps Mark as read, Archive chat and More actions in the tab order while the card is at rest, so Shift+Tab from the next card reaches them, and shows them only while the card is pointed at or focused (${ISSUE_1134})`, () => {
      renderCard();
      const buttons = screen.getByRole("button", { name: "Archive chat" }).parentElement!;
      const classes = buttons.className.split(" ");

      expect(classes).not.toContain("tw-hidden");
      expect(classes).toEqual(
        expect.arrayContaining([
          "tw-opacity-0",
          "tw-pointer-events-none",
          "group-focus-within:tw-opacity-100",
          "group-focus-within:tw-pointer-events-auto",
          "group-hover:tw-opacity-100",
          "group-hover:tw-pointer-events-auto",
        ])
      );
      expect(
        within(buttons)
          .getAllByRole("button")
          .map((button) => button.tabIndex)
      ).toEqual([0, 0, 0]);
    });

    it(`opens the menu with every chat action on right-click, keeping the header's room for the buttons while it is open (${ISSUE_1134})`, () => {
      const handleContextMenu = jest.fn();
      renderCard({
        isSessionOpen: true,
        selection: { ...fixedSelection(), handleContextMenu },
      });

      fireEvent.contextMenu(openCard());

      expect(menuEntries()).toEqual([
        "Pin chat",
        "Open chat note",
        "Rename",
        "Copy chat link",
        "Archive chat",
        "Shut down",
        "Delete",
      ]);
      expect(handleContextMenu).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(headerLine().className).toContain("tw-pr-20");
      expect(headerLine().lastElementChild!.className).toContain("tw-hidden");
    });

    it(`fits the menu into the room the Copilot pane leaves around the card, scrolling it there, so a pane split top and bottom never shows it over the other pane (${ISSUE_1140})`, () => {
      renderCard();

      fireEvent.contextMenu(openCard());

      expect(screen.getByRole("menu").className).toEqual(
        expect.stringContaining(
          "tw-max-h-[var(--radix-dropdown-menu-content-available-height)] tw-overflow-y-auto"
        )
      );
    });

    it(`keeps the menu open when focus moves to the chat input just after it opens, as when the click made Copilot the active pane (${ISSUE_1134})`, () => {
      renderCard();
      const input = document.createElement("textarea");
      document.body.appendChild(input);

      fireEvent.contextMenu(openCard());
      act(() => input.focus());

      expect(screen.getByRole("menu")).toBeTruthy();
      input.remove();
    });

    it.each([
      ["Shift+F10", { key: "F10", shiftKey: true }],
      ["the context-menu key", { key: "ContextMenu" }],
    ])(
      `opens the menu from the focused card on %s, and one Escape closes it and returns focus to the card (${ISSUE_1134})`,
      async (_name, key) => {
        renderCard();
        openCard().focus();

        fireEvent.keyDown(openCard(), key);
        expect(screen.getByRole("menu")).toBeTruthy();

        fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
        expect(screen.queryByRole("menu")).toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(openCard()));
      }
    );

    it(`leaves focus where the user clicked when a menu opened from the card's key closes on a click outside it (${ISSUE_1134})`, () => {
      jest.useFakeTimers();
      renderCard();
      const input = document.createElement("textarea");
      document.body.appendChild(input);
      openCard().focus();
      fireEvent.keyDown(openCard(), { key: "F10", shiftKey: true });
      act(() => jest.runOnlyPendingTimers());

      fireEvent.pointerDown(input);
      input.focus();
      act(() => jest.runOnlyPendingTimers());

      expect(screen.queryByRole("menu")).toBeNull();
      expect(document.activeElement).toBe(input);
      input.remove();
      jest.useRealTimers();
    });

    it.each([
      ["Rename", undefined],
      ["Delete", undefined],
      ["Archive 2 chats", 2],
      ["Delete 2 chats", 2],
    ])(
      `returns focus to the card when the %s dialog chosen from its menu closes and the chat stays listed (${ISSUE_1134})`,
      async (entry, selectedCount) => {
        mockDialogCloses.length = 0;
        const selected = [chat(), chat({ id: "Copilot/Chats/b.md", title: "B" })];
        renderCard({ selection: fixedSelection(selectedCount ? selected : undefined) });
        openCard().focus();
        fireEvent.keyDown(openCard(), { key: "F10", shiftKey: true });

        fireEvent.click(screen.getByRole("menuitem", { name: entry }));
        await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
        act(() => (document.activeElement as HTMLElement | null)?.blur());
        mockDialogCloses.forEach((close) => close());

        expect(document.activeElement).toBe(openCard());
      }
    );

    it(`shows Archive N chats and Delete N chats in the menu of a selected card when several chats are selected, and marks the card selected (${ISSUE_1134})`, () => {
      const selected = [chat(), chat({ id: "Copilot/Chats/b.md", title: "B" })];
      renderCard({ selection: fixedSelection(selected) });

      fireEvent.contextMenu(openCard());

      expect(menuEntries()).toEqual(["Archive 2 chats", "Delete 2 chats"]);
      expect(openCard().parentElement!.className).toContain("tw-ring-1");
    });

    it(`asks to archive the selected chats and names Archive, where the new home lists archived chats (${ISSUE_1134})`, () => {
      const selected = [chat(), chat({ id: "Copilot/Chats/b.md", title: "B" })];
      renderCard({ selection: fixedSelection(selected) });
      fireEvent.contextMenu(openCard());

      fireEvent.click(screen.getByRole("menuitem", { name: "Archive 2 chats" }));

      expect(jest.mocked(ConfirmModal).mock.lastCall?.[2]).toBe(
        "Archive 2 chats? Any running tasks in these chats will stop. You can find them under Archive."
      );
    });

    it("keeps focus on the card when Mark as read leaves it listed without the Mark as read button (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      const { rerender, onMarkRead } = renderCard();
      const markRead = screen.getByRole("button", { name: "Mark as read" });
      markRead.focus();

      fireEvent.click(markRead);
      rerender({ item: chat({ unread: undefined }), status: "idle" });

      expect(onMarkRead).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(document.activeElement).toBe(openCard());
    });

    it(`hands focus to the next card, also across groups of the list, or to the previous one after the last, when a focused card leaves the list (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060, ${ISSUE_1134})`, () => {
      const items = ["Alpha", "Bravo", "Charlie"].map((title) => chat({ id: title, title }));
      const renderList = (listed: ChatHistoryItem[]) => (
        <Providers>
          <div data-recent-chat-list="">
            <section>
              {listed.slice(0, 2).map((item) => card({ key: item.id, item } as never))}
            </section>
            <div>{listed.slice(2).map((item) => card({ key: item.id, item } as never))}</div>
          </div>
        </Providers>
      );
      const { rerender } = render(renderList(items));
      const bravoArchive = screen.getAllByRole("button", { name: "Archive chat" })[1];
      bravoArchive.focus();

      rerender(renderList([items[0], items[2]]));
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Charlie/ }));

      rerender(renderList([items[0]]));
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Alpha/ }));
    });

    it("calls onFocusLost when the focused card leaves and no other card is listed, and leaves focus alone when an unfocused card leaves (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      const onFocusLost = jest.fn();
      const outside = document.createElement("button");
      document.body.appendChild(outside);
      const { rerender } = render(card({ onFocusLost, item: chat({ id: "a" }) }), {
        wrapper: Providers,
      });
      outside.focus();

      rerender(<div />);
      expect(onFocusLost).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(outside);

      rerender(card({ onFocusLost, item: chat({ id: "b" }) }));
      screen.getByRole("button", { name: "Archive chat" }).focus();
      rerender(<div />);
      expect(onFocusLost).toHaveBeenCalledTimes(1);
      outside.remove();
    });

    it("hides Mark as read when the caller passes no handler for it", () => {
      renderCard({ onMarkRead: undefined });

      expect(screen.queryByRole("button", { name: "Mark as read" })).toBeNull();
      expect(screen.getByRole("button", { name: "Archive chat" })).toBeTruthy();
    });

    it.each([
      ["unread", "Unread result"],
      ["waiting", "Waiting for you"],
      ["running", "Responding"],
    ] as const)(
      "shows a %s chat's row status icon in place of the time (https://github.com/Brevilabs/obsidian-copilot-private/issues/1122)",
      (status, label) => {
        renderCard({ status });

        expect(screen.getByText(label)).toBeTruthy();
        expect(screen.queryByText("5m")).toBeNull();
      }
    );

    it("names a chat Copilot flagged with a hover tooltip on its status icon, which stays in place beside the hover buttons, while a chat waiting on a request keeps its plain status (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      const { rerender } = renderCard({ status: "waiting", waitingDetectedByAi: true });

      const icon = screen.getByRole("img", { name: "Copilot detects this chat needs you" });
      expect(icon.getAttribute("title")).toBeNull();
      expect(screen.queryByText("Waiting for you")).toBeNull();
      expect(headerLine().lastElementChild!.className).not.toContain("group-hover:tw-hidden");
      expect(headerLine().className).not.toContain("group-hover:tw-pr");
      expect(headerLine().firstElementChild!.className).toContain("group-hover:tw-pr");

      rerender({ status: "waiting", waitingDetectedByAi: false });
      expect(screen.queryByRole("img", { name: "Copilot detects this chat needs you" })).toBeNull();
      expect(screen.getByText("Waiting for you")).toBeTruthy();
      expect(headerLine().lastElementChild!.className).toContain("group-hover:tw-hidden");
    });

    it("links the flag's popover to the AI chat status guide, and neither clicking the guide nor right-clicking the popover acts on the chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", async () => {
      const { onOpen } = renderCard({ status: "waiting", waitingDetectedByAi: true });

      fireEvent.pointerMove(
        screen.getByRole("img", { name: "Copilot detects this chat needs you" }),
        { pointerType: "mouse" }
      );
      const guide = await screen.findByRole("link", { name: "How it works ↗" });
      expect(guide.getAttribute("href")).toBe("https://docs.obsidiancopilot.com/ai-chat-status/");

      fireEvent.click(guide);
      fireEvent.contextMenu(guide);
      expect(onOpen).not.toHaveBeenCalled();
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it("shows the time instead of a status icon and dims the title and reply on a read card, while the title keeps its weight (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      renderCard({ status: "idle", item: chat({ unread: undefined }) });

      expect(screen.queryByText("Unread result")).toBeNull();
      expect(screen.getByText("5m")).toBeTruthy();
      expect(screen.getByText("Q4 reading list").className).toContain("tw-text-muted");
      expect(screen.getByText("Q4 reading list").className).toContain("tw-font-semibold");
      expect(screen.getByText("I grouped the 14 papers into four themes.").className).toContain(
        "tw-text-faint"
      );
    });

    it(`marks only the current chat, on a full card and a one-line row, with a bar at its left edge on an uncolored background, and keeps its title at full strength once read (${ISSUE_1161})`, () => {
      const item = chat({ unread: undefined });
      const { container, rerender } = renderCard({ item, status: "idle" });
      const root = () => container.querySelector("[data-recent-chat-card]")!;
      const bar = () => container.querySelector("[data-current-chat-bar]");
      expect(bar()).toBeNull();

      for (const oneLine of [false, true]) {
        rerender({ item, status: "idle", current: true, oneLine });

        expect(openCard().getAttribute("aria-current")).toBe("true");
        expect(bar()).not.toBeNull();
        expect(root().className).not.toContain("accent");
        expect(screen.getByText("Q4 reading list").className).toContain("tw-text-normal");
      }
    });

    it(`does not dim a running chat that was read before (${ISSUE_1134})`, () => {
      renderCard({ status: "running", item: chat({ unread: undefined }) });

      expect(screen.getByText("Q4 reading list").className).toContain("tw-text-normal");
    });
  });
});
