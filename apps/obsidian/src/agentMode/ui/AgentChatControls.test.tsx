import { AgentChatControls } from "@/agentMode/ui/AgentChatControls";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppContext } from "@/context";
import { useSettingsValue } from "@/settings/model";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "obsidian";
import * as React from "react";

jest.mock("@/settings/model", () => ({
  useSettingsValue: jest.fn().mockReturnValue({ autosaveChat: true }),
}));

const mockUseSettingsValue = useSettingsValue as jest.Mock;

function renderSessionControls(
  props: Partial<React.ComponentProps<typeof AgentChatControls>> = {}
) {
  return render(
    <AppContext.Provider value={new App()}>
      <TooltipProvider>
        <AgentChatControls
          onNewChat={() => {}}
          chatHistoryItems={[]}
          onLoadChat={async () => {}}
          onUpdateChatTitle={async () => {}}
          onDeleteChat={async () => {}}
          {...props}
        />
      </TooltipProvider>
    </AppContext.Provider>
  );
}

function openMoreActions(): HTMLElement {
  fireEvent.pointerDown(screen.getByLabelText("More actions"), { button: 0, ctrlKey: false });
  return screen.getByRole("menu");
}

describe("AgentChatControls", () => {
  beforeAll(() => {
    if (!("PointerEvent" in window)) {
      (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
    }
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  describe("AgentChatControls()", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      mockUseSettingsValue.mockReturnValue({ autosaveChat: true });
    });

    it("does not show a lone link control before a session exists https://github.com/logancyang/obsidian-copilot/issues/3271", () => {
      render(
        <TooltipProvider>
          <AgentChatControls />
        </TooltipProvider>
      );
      expect(screen.queryByLabelText("More actions")).toBeNull();
    });

    it("keeps the bar to the usage meter, New chat, Save chat as note, Chat history, and More actions", () => {
      mockUseSettingsValue.mockReturnValue({ autosaveChat: false });
      renderSessionControls({
        usageMeter: <span aria-label="Context usage" />,
        onSaveAsNote: () => {},
      });

      const labels = Array.from(document.querySelectorAll("[aria-label]")).map((el) =>
        el.getAttribute("aria-label")
      );
      expect(labels).toEqual([
        "Context usage",
        "New chat",
        "Save chat as note",
        "Chat history",
        "More actions",
      ]);
    });

    it("adds the class names it is given to the bar, so the Copilot home can inset its right end as its design does (https://github.com/Brevilabs/obsidian-copilot-private/issues/1137)", () => {
      const { container } = renderSessionControls({ className: "tw-pr-2" });

      const bar = container.firstElementChild as HTMLElement;
      expect(bar.classList).toContain("tw-p-1");
      expect(bar.classList).toContain("tw-pr-2");
    });

    it("shows the running-tasks count alone at the start of the bar (https://github.com/Brevilabs/obsidian-copilot-private/issues/749)", () => {
      const { container } = renderSessionControls({
        tasksIndicator: <span>2 tasks running</span>,
      });

      expect(container.firstElementChild?.firstElementChild?.textContent).toBe("2 tasks running");
    });

    it("opens the chat's saved note from the More actions menu", () => {
      const onOpenChatNote = jest.fn();
      renderSessionControls({ onOpenChatNote });

      fireEvent.click(within(openMoreActions()).getByRole("menuitem", { name: "Open chat note" }));

      expect(onOpenChatNote).toHaveBeenCalledTimes(1);
    });

    it("leaves Open chat note out of the More actions menu when the chat has no saved note", () => {
      renderSessionControls();

      expect(
        within(openMoreActions()).queryByRole("menuitem", { name: "Open chat note" })
      ).toBeNull();
    });

    it("copies the chat link from the More actions menu", () => {
      const onCopyChatLink = jest.fn();
      renderSessionControls({ onCopyChatLink });

      fireEvent.click(within(openMoreActions()).getByRole("menuitem", { name: "Copy chat link" }));

      expect(onCopyChatLink).toHaveBeenCalledTimes(1);
    });

    it("puts Rename first, and a divider before Archive chat with Shut down after it, in More actions when the new Copilot home asks for them, https://github.com/Brevilabs/obsidian-copilot-private/issues/1136", () => {
      const onRenameChat = jest.fn();
      const onShutDownChat = jest.fn();
      renderSessionControls({
        onOpenChatNote: () => {},
        onCopyChatLink: () => {},
        onSetChatArchived: async () => {},
        onRenameChat,
        onShutDownChat,
      });

      const menu = openMoreActions();
      expect(
        within(menu)
          .getAllByRole("menuitem")
          .map((item) => item.textContent)
      ).toEqual(["Rename", "Open chat note", "Copy chat link", "Archive chat", "Shut down"]);
      expect(within(menu).getByRole("separator").nextElementSibling?.textContent).toBe(
        "Archive chat"
      );
      fireEvent.click(within(menu).getByRole("menuitem", { name: "Rename" }));
      expect(onRenameChat).toHaveBeenCalledTimes(1);
      fireEvent.click(within(openMoreActions()).getByRole("menuitem", { name: "Shut down" }));
      expect(onShutDownChat).toHaveBeenCalledTimes(1);
    });

    it("offers neither Rename, Shut down nor a divider in More actions when they are not asked for, as in today's chat tabs", () => {
      renderSessionControls();

      const menu = openMoreActions();
      expect(within(menu).queryByRole("menuitem", { name: "Rename" })).toBeNull();
      expect(within(menu).queryByRole("menuitem", { name: "Shut down" })).toBeNull();
      expect(within(menu).queryByRole("separator")).toBeNull();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/968 archives the open chat from the More actions menu", () => {
      const onSetChatArchived = jest.fn(async () => {});
      renderSessionControls({ onSetChatArchived });

      fireEvent.click(within(openMoreActions()).getByRole("menuitem", { name: "Archive chat" }));

      expect(onSetChatArchived).toHaveBeenCalledWith(true);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/968 offers Unarchive chat instead of Archive chat when the open chat is archived", () => {
      const onSetChatArchived = jest.fn(async () => {});
      renderSessionControls({ chatArchived: true, onSetChatArchived });

      const menu = openMoreActions();
      expect(within(menu).queryByRole("menuitem", { name: "Archive chat" })).toBeNull();
      fireEvent.click(within(menu).getByRole("menuitem", { name: "Unarchive chat" }));

      expect(onSetChatArchived).toHaveBeenCalledWith(false);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/702 and https://github.com/Brevilabs/obsidian-copilot-private/issues/968 disable Copy chat link, Add to bookmarks, and Archive chat in an empty chat and explains on hover that a message is needed", async () => {
      const onSetChatBookmarked = jest.fn(async () => {});
      renderSessionControls({ onSetChatBookmarked });

      const menu = openMoreActions();
      for (const name of ["Copy chat link", "Add to bookmarks", "Archive chat"]) {
        const item = within(menu).getByRole("menuitem", { name });
        expect(item.getAttribute("aria-disabled")).toBe("true");
        fireEvent.focus(item.parentElement!);
        expect((await screen.findByRole("tooltip")).textContent).toBe(
          "Send a message to the chat first."
        );
        fireEvent.blur(item.parentElement!);
      }
      expect(onSetChatBookmarked).not.toHaveBeenCalled();
    });

    it("bookmarks the open chat from the More actions menu", async () => {
      const onSetChatBookmarked = jest.fn(async () => {});
      renderSessionControls({
        getChatBookmarkState: async () => "not-bookmarked",
        onSetChatBookmarked,
      });

      const menu = openMoreActions();
      fireEvent.click(await within(menu).findByRole("menuitem", { name: "Add to bookmarks" }));

      expect(onSetChatBookmarked).toHaveBeenCalledWith(true);
    });

    it("opens the More actions menu in the chat's own window when another window is active", () => {
      renderSessionControls();
      const otherWindowDocument = document.implementation.createHTMLDocument();
      const globals = window as unknown as { activeDocument: Document };
      globals.activeDocument = otherWindowDocument;
      try {
        openMoreActions();
      } finally {
        globals.activeDocument = document;
      }

      expect(otherWindowDocument.querySelector('[role="menu"]')).toBeNull();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 reports an error about the open chat from the More actions menu", () => {
      const onReportError = jest.fn();
      renderSessionControls({ onReportError });

      const item = within(openMoreActions()).getByRole("menuitem", { name: "Report an issue" });
      expect(item.getAttribute("aria-disabled")).toBeNull();
      fireEvent.click(item);

      expect(onReportError).toHaveBeenCalledTimes(1);
    });

    it("offers a Save chat as note button in the bar only when autosave is off", () => {
      const onSaveAsNote = jest.fn();
      mockUseSettingsValue.mockReturnValue({ autosaveChat: true });
      const { unmount } = renderSessionControls({ onSaveAsNote });
      expect(screen.queryByLabelText("Save chat as note")).toBeNull();
      unmount();

      mockUseSettingsValue.mockReturnValue({ autosaveChat: false });
      renderSessionControls({ onSaveAsNote });
      fireEvent.click(screen.getByLabelText("Save chat as note"));

      expect(onSaveAsNote).toHaveBeenCalledTimes(1);
    });
  });
});
