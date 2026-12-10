import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  countUnreadChats,
  RecentChatCard,
  type RecentChatCardProps,
} from "@/agentMode/ui/RecentChatCard";
import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type { ChatReply } from "@/agentMode/session/types";

const MINUTE = 60_000;
const ISSUE_1064 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1064";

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

function renderCard(props: Partial<RecentChatCardProps> = {}) {
  const handlers = {
    onOpen: jest.fn(),
    onOpenFile: jest.fn(),
    onMarkRead: jest.fn(),
    onArchive: jest.fn(),
  };
  const view = render(
    <RecentChatCard
      item={chat()}
      status="unread"
      resolveImageSrc={(image) => `app://vault/${image}`}
      {...handlers}
      {...props}
    />
  );
  return { ...view, ...handlers };
}

describe("RecentChatCard", () => {
  describe("RecentChatCard()", () => {
    it("shows a teammate chat's face and name above the chat title", () => {
      const { container } = renderCard({ teammate: { name: "Maya", faceSrc: "app://faces/maya" } });

      expect(screen.getByText("Maya")).toBeTruthy();
      expect(screen.getByText("Q4 reading list")).toBeTruthy();
      expect(container.querySelector("img[src='app://faces/maya']")).not.toBeNull();
      expect(screen.queryByText("Copilot")).toBeNull();
    });

    it("shows Copilot with the chat's agent icon when the chat has no teammate", () => {
      const CodexIcon = chatBackendIcon({ backendId: "codex" });
      const expectedIcon = render(<CodexIcon className="tw-size-4" />).container.innerHTML;

      const { container } = renderCard({ item: chat({ backendId: "codex" }) });

      expect(screen.getByText("Copilot")).toBeTruthy();
      expect(container.querySelector("button span[aria-hidden='true']")?.innerHTML).toBe(
        expectedIcon
      );
      expect(container.querySelector("img")).toBeNull();
    });

    it("shows the project badge only when the caller passes a project name", () => {
      const { rerender } = renderCard({ projectName: "Travel" });
      expect(screen.getByLabelText("Project: Travel")).toBeTruthy();

      rerender(
        <RecentChatCard
          item={chat()}
          status="unread"
          resolveImageSrc={(image) => image}
          onOpen={jest.fn()}
          onOpenFile={jest.fn()}
          onArchive={jest.fn()}
        />
      );
      expect(screen.queryByLabelText("Project: Travel")).toBeNull();
    });

    it("shows a read chat's time of the last reply, or of the last visit when it has no saved reply", () => {
      const { rerender } = renderCard({ status: "idle", item: chat({ unread: undefined }) });
      expect(screen.getByText("5m")).toBeTruthy();

      rerender(
        <RecentChatCard
          item={chat({ unread: undefined, lastReplyAt: undefined, reply: undefined })}
          status="idle"
          resolveImageSrc={(image) => image}
          onOpen={jest.fn()}
          onOpenFile={jest.fn()}
          onArchive={jest.fn()}
        />
      );
      expect(screen.getByText("30m")).toBeTruthy();
    });

    it("shows a finished reply's text with no status label", () => {
      renderCard();

      expect(screen.getByText("I grouped the 14 papers into four themes.")).toBeTruthy();
      expect(screen.queryByText(/approval|ran into a problem/)).toBeNull();
    });

    it("shows nothing under the title when the saved reply has no text, as after a stopped turn, or when no reply is saved", () => {
      const { rerender } = renderCard({
        item: chat({ reply: reply({ kind: "reply", text: "" }) }),
      });
      expect(screen.getByText("Q4 reading list").nextElementSibling).toBeNull();

      rerender(
        <RecentChatCard
          item={chat({ reply: undefined })}
          status="unread"
          resolveImageSrc={(image) => image}
          onOpen={jest.fn()}
          onOpenFile={jest.fn()}
          onArchive={jest.fn()}
        />
      );
      expect(screen.getByText("Q4 reading list").nextElementSibling).toBeNull();
    });

    it("shows what a waiting chat asks the user to approve", () => {
      renderCard({
        item: chat({ reply: reply({ kind: "waiting", text: "Edit Travel/Lisbon.md" }) }),
      });

      expect(screen.getByText("Waiting for your approval:")).toBeTruthy();
      expect(screen.getByText("Edit Travel/Lisbon.md")).toBeTruthy();
    });

    it("shows a failed reply's error as the agent reported it, after the name of who replied", () => {
      renderCard({
        teammate: { name: "Maya", faceSrc: "app://faces/maya" },
        item: chat({ reply: reply({ kind: "failed", text: "Request timed out after 45 s." }) }),
      });

      expect(screen.getByText("Maya ran into a problem:")).toBeTruthy();
      expect(screen.getByText("Request timed out after 45 s.")).toBeTruthy();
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

    it("opens the chat on click, and marks it read or archives it from the hover actions without opening it", () => {
      const { onOpen, onMarkRead, onArchive } = renderCard();

      fireEvent.click(screen.getByText("Q4 reading list"));
      expect(onOpen).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");

      fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
      fireEvent.click(screen.getByRole("button", { name: "Archive chat" }));
      expect(onMarkRead).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(onArchive).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("keeps focus on the card when Mark as read leaves it listed without the Mark as read button (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      const { rerender, onMarkRead, onArchive, onOpen } = renderCard();
      const markRead = screen.getByRole("button", { name: "Mark as read" });
      markRead.focus();

      fireEvent.click(markRead);
      rerender(
        <RecentChatCard
          item={chat({ unread: undefined })}
          status="idle"
          resolveImageSrc={(image) => `app://vault/${image}`}
          onOpen={onOpen}
          onOpenFile={jest.fn()}
          onArchive={onArchive}
        />
      );

      expect(onMarkRead).toHaveBeenCalledWith("Copilot/Chats/q4-reading-list.md");
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Q4 reading list/ }));
    });

    it("hands focus to the next card, or to the previous one after the last, when a focused card leaves the list (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      const items = ["Alpha", "Bravo", "Charlie"].map((title) => chat({ id: title, title }));
      const renderList = (listed: ChatHistoryItem[]) => (
        <div>
          {listed.map((item) => (
            <RecentChatCard
              key={item.id}
              item={item}
              status="unread"
              resolveImageSrc={() => undefined}
              onOpen={jest.fn()}
              onOpenFile={jest.fn()}
              onMarkRead={jest.fn()}
              onArchive={jest.fn()}
            />
          ))}
        </div>
      );
      const { rerender } = render(renderList(items));
      const bravoArchive = screen.getAllByRole("button", { name: "Archive chat" })[1];
      bravoArchive.focus();

      fireEvent.click(bravoArchive);
      rerender(renderList([items[0], items[2]]));
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Charlie/ }));

      rerender(renderList([items[0]]));
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Alpha/ }));
    });

    it("calls onFocusLost when the focused card leaves and no other card is listed, and leaves focus alone when an unfocused card leaves (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      const onFocusLost = jest.fn();
      const outside = document.createElement("button");
      document.body.appendChild(outside);
      const { rerender } = renderCard({ onFocusLost, item: chat({ id: "a" }) });
      outside.focus();

      rerender(<div />);
      expect(onFocusLost).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(outside);

      rerender(
        <RecentChatCard
          item={chat({ id: "b" })}
          status="unread"
          resolveImageSrc={() => undefined}
          onOpen={jest.fn()}
          onOpenFile={jest.fn()}
          onArchive={jest.fn()}
          onFocusLost={onFocusLost}
        />
      );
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
      ["waiting", "Waiting for permission"],
      ["running", "Responding"],
    ] as const)(
      "shows a %s chat's row status icon in place of the time (https://github.com/Brevilabs/obsidian-copilot-private/issues/1122)",
      (status, label) => {
        renderCard({ status });

        expect(screen.getByText(label)).toBeTruthy();
        expect(screen.queryByText("5m")).toBeNull();
      }
    );

    it("shows the time instead of a status icon and dims the text on a read card, while the name keeps its weight (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      renderCard({ status: "idle", item: chat({ unread: undefined }) });

      expect(screen.queryByText("Unread result")).toBeNull();
      expect(screen.getByText("5m")).toBeTruthy();
      expect(screen.getByText("Q4 reading list").className).toContain("tw-text-muted");
      expect(screen.getByText("I grouped the 14 papers into four themes.").className).toContain(
        "tw-text-faint"
      );
      expect(screen.getByText("Copilot").className).toContain("tw-font-semibold");
    });

    it("marks the open chat's card as current and does not dim it once read", () => {
      renderCard({ active: true, status: "idle", item: chat({ unread: undefined }) });

      expect(
        screen.getByRole("button", { name: /Q4 reading list/ }).getAttribute("aria-current")
      ).toBe("true");
      expect(screen.getByText("Q4 reading list").className).toContain("tw-text-normal");
    });
  });

  describe("countUnreadChats()", () => {
    it("counts the unread chats that are not archived, as the Navigator's bell shows (https://github.com/Brevilabs/obsidian-copilot-private/issues/1062)", () => {
      const items = [
        chat({ id: "unread" }),
        chat({ id: "read", unread: undefined }),
        chat({ id: "archived-unread", archivedAt: Date.now() }),
        chat({ id: "unread-too" }),
      ];

      expect(countUnreadChats(items)).toBe(2);
    });
  });
});
