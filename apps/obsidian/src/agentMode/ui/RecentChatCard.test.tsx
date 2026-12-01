import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { RecentChatCard, type RecentChatCardProps } from "@/agentMode/ui/RecentChatCard";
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
      expect(container.querySelector("button > span[aria-hidden='true']")?.innerHTML).toBe(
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
          resolveImageSrc={(image) => image}
          onOpen={jest.fn()}
          onOpenFile={jest.fn()}
          onArchive={jest.fn()}
        />
      );
      expect(screen.queryByLabelText("Project: Travel")).toBeNull();
    });

    it("shows the time of the last reply, or of the last visit for a chat with no saved reply", () => {
      const { rerender } = renderCard();
      expect(screen.getByText("5m")).toBeTruthy();

      rerender(
        <RecentChatCard
          item={chat({ lastReplyAt: undefined, reply: undefined })}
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

    it("shows what a chat was waiting for once the request is gone after a restart", () => {
      renderCard({
        item: chat({ reply: reply({ kind: "was_waiting", text: "Edit Travel/Lisbon.md" }) }),
      });

      expect(screen.getByText("Was waiting for your approval:")).toBeTruthy();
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

    it(`lists the files the chat changed since it was read by name, marking the ones it created as new (${ISSUE_1064})`, () => {
      renderCard({
        item: chat({
          changedFiles: [
            { path: "Launch/Plan.md", status: "created" },
            { path: "Budget.md", status: "modified" },
          ],
        }),
      });

      const files = screen.getAllByRole("listitem").map((row) => row.textContent);
      expect(files).toEqual(["Plan.mdnew", "Budget.md"]);
      expect(screen.getByRole("button", { name: "Plan.md" }).getAttribute("title")).toBe(
        "Launch/Plan.md"
      );
    });

    it(`shows the first three changed files, then +N more counting the rest (${ISSUE_1064})`, () => {
      const changedFiles = ["a.md", "b.md", "c.md", "d.md", "e.md"].map((path) => ({
        path,
        status: "modified" as const,
      }));

      renderCard({ item: chat({ changedFiles }) });

      expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
        "a.md",
        "b.md",
        "c.md",
        "+2 more",
      ]);
    });

    it(`shows no file list when the chat changed no files (${ISSUE_1064})`, () => {
      renderCard();

      expect(screen.queryByRole("list")).toBeNull();
    });

    it(`opens a changed file on click without opening the chat (${ISSUE_1064})`, () => {
      const { onOpen, onOpenFile } = renderCard({
        item: chat({ changedFiles: [{ path: "Launch/Plan.md", status: "created" }] }),
      });

      fireEvent.click(screen.getByRole("button", { name: "Plan.md" }));

      expect(onOpenFile).toHaveBeenCalledWith("Launch/Plan.md");
      expect(onOpen).not.toHaveBeenCalled();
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
      const { rerender, onMarkRead, onArchive, onOpen } = renderCard({ variant: "activity" });
      const markRead = screen.getByRole("button", { name: "Mark as read" });
      markRead.focus();

      fireEvent.click(markRead);
      rerender(
        <RecentChatCard
          item={chat({ unread: undefined })}
          variant="activity"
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

    it("marks an unread card in the Activity variant with an Unread dot", () => {
      const { container } = renderCard({ variant: "activity" });

      expect(screen.getByText("Unread")).toBeTruthy();
      expect(container.querySelector("[data-unread-dot]")?.className).toContain(
        "tw-bg-interactive-accent"
      );
    });

    it("keeps the dot's slot but drops the dot and dims the text on a read Activity card, while the name keeps its weight (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", () => {
      const { container } = renderCard({ variant: "activity", item: chat({ unread: undefined }) });

      expect(screen.queryByText("Unread")).toBeNull();
      const dotSlot = container.querySelector("[data-unread-dot]");
      expect(dotSlot).not.toBeNull();
      expect(dotSlot?.className).not.toContain("tw-bg-interactive-accent");
      expect(screen.getByText("Q4 reading list").className).toContain("tw-text-muted");
      expect(screen.getByText("I grouped the 14 papers into four themes.").className).toContain(
        "tw-text-faint"
      );
      expect(screen.getByText("Copilot").className).toContain("tw-font-semibold");
    });

    it("has no dot slot and never dims in the Home variant", () => {
      const { container } = renderCard({ item: chat({ unread: undefined }) });

      expect(container.querySelector("[data-unread-dot]")).toBeNull();
      expect(screen.getByText("Q4 reading list").className).toContain("tw-text-normal");
    });
  });
});
