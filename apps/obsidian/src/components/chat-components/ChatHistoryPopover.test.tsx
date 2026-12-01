import { ChatHistoryPopover } from "@/components/chat-components/ChatHistoryPopover";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock("@/settings/model", () => ({
  useSettingsValue: jest.fn(() => ({ chatHistorySortStrategy: "recent" })),
}));

const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/429";
const usedAt = new Date("2026-01-01T00:00:00Z");
const history = ["Open research", "Saved research"].map((title) => ({
  id: title,
  title,
  createdAt: usedAt,
  lastAccessedAt: usedAt,
}));

describe("ChatHistoryPopover", () => {
  beforeEach(() => {
    window.IntersectionObserver = jest.fn(() => ({
      observe: jest.fn(),
      disconnect: jest.fn(),
    })) as unknown as typeof IntersectionObserver;
  });
  describe("ChatHistoryPopover()", () => {
    it("https://github.com/logancyang/obsidian-copilot/issues/2888 shows the delete summary of the chat being confirmed", () => {
      render(
        <ChatHistoryPopover
          chatHistory={history}
          onUpdateTitle={jest.fn()}
          onDeleteChat={async () => {}}
          getDeleteSummary={(chat) => `Summary for ${chat.title}`}
        >
          <button type="button">History</button>
        </ChatHistoryPopover>
      );
      fireEvent.click(screen.getByText("History"));
      expect(screen.queryByText(/^Summary for/)).toBeNull();

      fireEvent.click(screen.getAllByTitle("Delete file")[0]);

      expect(screen.getAllByText(/^Summary for/)).toHaveLength(1);
    });
    it("opens the chosen chat's saved note from its Open chat note button without loading the chat", async () => {
      const onOpenSourceFile = jest.fn(async () => {});
      const onLoadChat = jest.fn(async () => {});
      render(
        <ChatHistoryPopover
          chatHistory={history}
          onUpdateTitle={jest.fn()}
          onDeleteChat={async () => {}}
          onLoadChat={onLoadChat}
          onOpenSourceFile={onOpenSourceFile}
        >
          <button type="button">History</button>
        </ChatHistoryPopover>
      );
      fireEvent.click(screen.getByText("History"));

      await act(async () => fireEvent.click(screen.getAllByTitle("Open chat note")[1]));

      expect(onOpenSourceFile).toHaveBeenCalledWith(history[1].id);
      expect(onLoadChat).not.toHaveBeenCalled();
    });
    it(`${issue} closes an open session while preserving its saved history and leaving the popover open`, async () => {
      const onCloseSession = jest.fn(async () => {});
      const onLoadChat = jest.fn(async () => {});
      const onDeleteChat = jest.fn(async () => {});
      const props = {
        chatHistory: history,
        onUpdateTitle: jest.fn(),
        onDeleteChat,
        onLoadChat,
        onCloseSession,
      };
      const { rerender } = render(
        <ChatHistoryPopover {...props} openChatIds={new Set([history[0].id])}>
          <button type="button">History</button>
        </ChatHistoryPopover>
      );
      fireEvent.click(screen.getByText("History"));
      expect(screen.getAllByLabelText("Running")).toHaveLength(1);
      const button = screen.getByRole("button", { name: "Shut down" });
      fireEvent.keyDown(button, { key: "Enter" });
      await act(async () => fireEvent.click(button));
      expect(onCloseSession).toHaveBeenCalledWith(history[0].id);
      expect(onLoadChat).not.toHaveBeenCalled();
      expect(onDeleteChat).not.toHaveBeenCalled();
      rerender(
        <ChatHistoryPopover {...props} openChatIds={new Set()}>
          <button type="button">History</button>
        </ChatHistoryPopover>
      );
      expect(screen.queryByLabelText("Running")).toBeNull();
      expect(screen.queryByRole("button", { name: "Shut down" })).toBeNull();
      expect(screen.getByText("Open research")).toBeTruthy();
      expect(screen.getByText("Saved research")).toBeTruthy();
      await act(async () =>
        fireEvent.keyDown(screen.getByRole("button", { name: "Open research" }), { key: "Enter" })
      );
      expect(onLoadChat).toHaveBeenCalledWith(history[0].id);
    });

    it(`${issue} keeps the live-session dot while showing the responding spinner`, () => {
      render(
        <ChatHistoryPopover
          chatHistory={history}
          openChatIds={new Set(history.map((chat) => chat.id))}
          runningChatIds={new Set([history[0].id])}
          onCloseSession={async () => {}}
          onUpdateTitle={async () => {}}
          onDeleteChat={async () => {}}
          onLoadChat={async () => {}}
        >
          <button type="button">History</button>
        </ChatHistoryPopover>
      );

      fireEvent.click(screen.getByText("History"));
      expect(screen.getByLabelText("Responding")).toBeTruthy();
      expect(screen.getAllByLabelText("Running")).toHaveLength(2);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1059 marks a chat that is unread only in the saved chat index, as after a restart, with the unread dot", () => {
      render(
        <ChatHistoryPopover
          chatHistory={[{ ...history[0], unread: true }, history[1]]}
          onUpdateTitle={jest.fn()}
          onDeleteChat={async () => {}}
        >
          <button type="button">History</button>
        </ChatHistoryPopover>
      );
      fireEvent.click(screen.getByText("History"));

      const unreadDot = (title: string) =>
        screen.getByTitle(title).parentElement?.querySelector(".tw-bg-interactive-accent");
      expect(unreadDot(history[0].title)).not.toBeNull();
      expect(unreadDot(history[1].title)).toBeNull();
    });
  });
});
