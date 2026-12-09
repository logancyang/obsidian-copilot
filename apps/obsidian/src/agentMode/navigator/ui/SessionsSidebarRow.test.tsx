import {
  SessionsSidebarRow,
  mostUrgentStatus,
  resolveSessionStatus,
} from "@/agentMode/navigator/ui/SessionsSidebarRow";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import {
  inertChatActions,
  sidebarChat,
} from "@/agentMode/navigator/ui/testing/sessionsSidebarFixtures";
import { AppContext } from "@/context";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "obsidian";
import type { SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import React from "react";

function renderRow(overrides: Partial<React.ComponentProps<typeof SessionsSidebarRow>> = {}) {
  const props = {
    item: sidebarChat("chats/plan.md", "Plan the fall launch", 5),
    status: "idle" as SessionStatus,
    active: false,
    isSessionOpen: false,
    actions: inertChatActions({ getChatBookmarkState: () => new Promise<never>(() => {}) }),
    onSelect: jest.fn(),
    ...overrides,
  };
  render(
    <AppContext.Provider value={new App()}>
      <SessionsSidebarRow {...props} />
    </AppContext.Provider>
  );
  return props;
}

function openRowMenu(): HTMLElement {
  fireEvent.pointerDown(screen.getByRole("button", { name: "More actions" }), {
    button: 0,
    ctrlKey: false,
  });
  return screen.getByRole("menu");
}

describe("SessionsSidebarRow", () => {
  beforeAll(installRadixMenuPolyfills);

  describe("SessionsSidebarRow()", () => {
    it("shows the chat title as the row's name and selects the chat on click", () => {
      const { onSelect } = renderRow();

      fireEvent.click(screen.getByRole("button", { name: "Plan the fall launch" }));

      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it("marks the row as the current chat only when it is active", () => {
      renderRow({ active: true });
      expect(
        screen.getByRole("button", { name: "Plan the fall launch" }).getAttribute("aria-current")
      ).toBe("true");
    });

    it("leaves the row unmarked when it is not active", () => {
      renderRow({ active: false });
      expect(
        screen.getByRole("button", { name: "Plan the fall launch" }).hasAttribute("aria-current")
      ).toBe(false);
    });

    it.each([
      ["running", "Responding"],
      ["waiting", "Waiting for permission"],
    ] as const)("labels a %s row with its status icon", (status, label) => {
      renderRow({ status });

      expect(screen.getByText(label)).toBeTruthy();
    });

    it("shows no status icon on an idle row", () => {
      renderRow({ status: "idle" });

      expect(
        screen.getByRole("button", { name: "Plan the fall launch" }).querySelector("[aria-label]")
      ).toBeNull();
    });

    it("shows no status icon on an idle chat whose session is loaded, so a dot only ever means the chat needs the user, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", () => {
      renderRow({ isSessionOpen: true });

      const row = screen.getByRole("button", { name: "Plan the fall launch" });
      expect(row.querySelectorAll("svg")).toHaveLength(1);
      expect(row.querySelector(".tw-rounded-full")).toBeNull();
    });

    it("shows a bell in the spinner's accent color and bolds the title of a chat with an unseen result for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow({ isSessionOpen: true, status: "unread" });

      const row = screen.getByRole("button", { name: /Plan the fall launch/ });
      const bell = within(row).getByText("Unread result").parentElement!.querySelector("svg")!;
      expect(bell.getAttribute("class")).toContain("lucide-bell");
      expect(bell.getAttribute("class")).toContain("tw-text-accent");
      expect(within(row).getByText("Plan the fall launch").className).toContain("tw-font-semibold");
    });

    it("marks a chat waiting for permission with a red circled question mark for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow({ status: "waiting" });

      const icon = screen.getByText("Waiting for permission").parentElement!.querySelector("svg")!;
      expect(icon.getAttribute("class")).toContain("lucide-circle-help");
      expect(icon.getAttribute("class")).toContain("tw-text-error");
    });

    it("shows the Unread result bell on a chat whose agent has stopped for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow({ isSessionOpen: false, status: "unread" });

      expect(screen.getByText("Unread result")).toBeTruthy();
    });

    it("shows a seen chat's title at normal weight for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
      renderRow({ isSessionOpen: true });

      expect(screen.getByText("Plan the fall launch").className).not.toContain("tw-font-semibold");
    });

    it("shows the logo of the chat's agent before its title for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow({
        item: sidebarChat("chats/plan.md", "Plan the fall launch", 5, { backendId: "codex" }),
      });

      const row = screen.getByRole("button", { name: "Plan the fall launch" });
      const logo = row.querySelector("svg")!;
      expect(logo.getAttribute("class")).not.toContain("lucide-message-circle");
      expect(
        logo.compareDocumentPosition(within(row).getByText("Plan the fall launch")) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it("shows a generic chat icon before the title of a chat with no agent for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow();

      const row = screen.getByRole("button", { name: "Plan the fall launch" });
      expect(row.querySelector("svg")!.getAttribute("class")).toContain("lucide-message-circle");
    });

    it("shows the face the list gives an agent chat in place of its backend logo for https://github.com/Brevilabs/obsidian-copilot-private/issues/938", () => {
      const Face = ({ className }: { className?: string }) => (
        <img src="face:coco" alt="" className={className} />
      );
      renderRow({
        item: sidebarChat("chats/plan.md", "Plan the fall launch", 5, {
          backendId: "codex",
          agent: "coco",
        }),
        getIcon: (item) => (item.agent === "coco" ? Face : undefined),
      });

      const row = screen.getByRole("button", { name: "Plan the fall launch" });
      expect(row.querySelector("img")?.getAttribute("src")).toBe("face:coco");
      expect(row.querySelector("img")?.className).toBe("tw-size-3.5");
      expect(row.querySelectorAll("svg")).toHaveLength(0);
    });

    it("keeps the backend logo when the list gives the chat no face for https://github.com/Brevilabs/obsidian-copilot-private/issues/938", () => {
      renderRow({
        item: sidebarChat("chats/plan.md", "Plan the fall launch", 5, { backendId: "codex" }),
        getIcon: () => undefined,
      });

      const row = screen.getByRole("button", { name: "Plan the fall launch" });
      expect(row.querySelector("img")).toBeNull();
      expect(row.querySelector("svg")!.getAttribute("class")).not.toContain(
        "lucide-message-circle"
      );
    });

    it("dims a seen chat that is not the current one to the group-label color for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow({ isSessionOpen: true });

      const title = screen.getByText("Plan the fall launch");
      expect(title.parentElement!.className).toContain("tw-text-muted");
      expect(title.className).toContain("tw-text-inherit");
    });

    it("shows the current chat in the normal text color for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
      renderRow({ active: true });

      const title = screen.getByText("Plan the fall launch");
      expect(title.parentElement!.className).toContain("tw-text-normal");
      expect(title.className).not.toContain("tw-font-semibold");
    });

    it.each(["waiting", "unread"] as const)(
      "shows a %s chat with a bright bold title for https://github.com/Brevilabs/obsidian-copilot-private/issues/890",
      (status) => {
        renderRow({ status });

        const title = screen.getByText("Plan the fall launch");
        expect(title.parentElement!.className).toContain("tw-text-normal");
        expect(title.className).toContain("tw-font-semibold");
      }
    );

    it("places the status at the row's right end, after the title, for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
      renderRow({ isSessionOpen: true, status: "waiting" });

      const row = screen.getByRole("button", { name: /Plan the fall launch/ });
      const title = within(row).getByText("Plan the fall launch");
      const status = within(row).getByText("Waiting for permission");
      expect(title.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(row.querySelector(".tw-order-first")).toBeNull();
    });

    it("offers Pin chat, Archive chat and More actions, in that order, after the title for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      renderRow({ isSessionOpen: false, actions: inertChatActions({ onCloseSession: jest.fn() }) });

      const names = screen
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));

      expect(names).toEqual([null, "Pin chat", "Archive chat", "More actions"]);
    });

    it("adds Shut down after Pin chat on a chat whose session is loaded, as the home recent chats rows do, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", () => {
      renderRow({ isSessionOpen: true, actions: inertChatActions({ onCloseSession: jest.fn() }) });

      const names = screen
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));

      expect(names).toEqual([null, "Pin chat", "Shut down", "Archive chat", "More actions"]);
    });

    it("shuts down a loaded chat's session from its Shut down button without opening the chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", () => {
      const actions = inertChatActions({ onCloseSession: jest.fn(async () => {}) });
      const { onSelect } = renderRow({ isSessionOpen: true, actions });

      fireEvent.click(screen.getByRole("button", { name: "Shut down" }));

      expect(actions.onCloseSession).toHaveBeenCalledWith("chats/plan.md");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("keeps the status's space and overlays the hover actions on the row's right end, so hovering moves nothing, for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      renderRow({ isSessionOpen: true, status: "waiting" });

      const statusSlot = screen.getByText("Waiting for permission").parentElement!.parentElement!;
      expect(statusSlot.className).toContain("group-hover:tw-invisible");
      expect(statusSlot.className).not.toContain("group-hover:tw-hidden");
      expect(screen.getByRole("button", { name: "Pin chat" }).parentElement!.className).toContain(
        "tw-absolute"
      );
    });

    it("pins an unpinned chat from its Pin chat button without opening the chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      const actions = inertChatActions({ onSetChatPinned: jest.fn(async () => {}) });
      const { onSelect } = renderRow({ actions });

      fireEvent.click(screen.getByRole("button", { name: "Pin chat" }));

      expect(actions.onSetChatPinned).toHaveBeenCalledWith("chats/plan.md", true);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("unpins a pinned chat from its Unpin chat button for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      const actions = inertChatActions({ onSetChatPinned: jest.fn(async () => {}) });
      renderRow({
        item: sidebarChat("chats/plan.md", "Plan the fall launch", 5, { pinnedAt: 1 }),
        actions,
      });

      fireEvent.click(screen.getByRole("button", { name: "Unpin chat" }));

      expect(actions.onSetChatPinned).toHaveBeenCalledWith("chats/plan.md", false);
    });

    it("archives the chat from its Archive chat button without opening the chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      const actions = inertChatActions({ onSetChatArchived: jest.fn(async () => {}) });
      const { onSelect } = renderRow({ actions });

      fireEvent.click(screen.getByRole("button", { name: "Archive chat" }));

      expect(actions.onSetChatArchived).toHaveBeenCalledWith("chats/plan.md", true);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("closes a live session from the row menu's Shut down item without opening the chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      const actions = inertChatActions({
        onCloseSession: jest.fn(async () => {}),
        getChatBookmarkState: () => new Promise<never>(() => {}),
      });
      const { onSelect } = renderRow({ isSessionOpen: true, actions });

      fireEvent.click(within(openRowMenu()).getByRole("menuitem", { name: "Shut down" }));

      expect(actions.onCloseSession).toHaveBeenCalledWith("chats/plan.md");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("offers no Shut down button or menu item when the chat's session is not loaded for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", () => {
      renderRow({
        isSessionOpen: false,
        status: "unread",
        actions: inertChatActions({
          onCloseSession: jest.fn(async () => {}),
          getChatBookmarkState: () => new Promise<never>(() => {}),
        }),
      });

      expect(screen.queryByRole("button", { name: "Shut down" })).toBeNull();
      expect(within(openRowMenu()).queryByRole("menuitem", { name: "Shut down" })).toBeNull();
    });

    it("labels a pinned chat with the name of its project for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      renderRow({ projectName: "Garden plans" });

      expect(screen.getByLabelText("Project: Garden plans")).toBeTruthy();
    });

    it("offers the landing shelf's chat actions from the row menu for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
      renderRow();

      const items = within(openRowMenu())
        .getAllByRole("menuitem")
        .map((entry) => entry.textContent);

      expect(items).toEqual(
        expect.arrayContaining(["Pin chat", "Open chat note", "Rename", "Archive chat", "Delete"])
      );
    });

    it("does not select the chat when a menu item is chosen for https://github.com/Brevilabs/obsidian-copilot-private/issues/693", () => {
      const { onSelect } = renderRow();

      fireEvent.click(within(openRowMenu()).getByRole("menuitem", { name: "Open chat note" }));

      expect(onSelect).not.toHaveBeenCalled();
    });

    it("opens the row menu from the context menu gesture", () => {
      renderRow();

      fireEvent.contextMenu(screen.getByRole("button", { name: "Plan the fall launch" }));

      expect(screen.getByRole("menu")).toBeTruthy();
    });
  });

  describe("resolveSessionStatus()", () => {
    it.each([
      [{ waiting: true, unread: true, running: true }, "waiting"],
      [{ waiting: false, unread: true, running: true }, "running"],
      [{ waiting: false, unread: true, running: false }, "unread"],
      [{ waiting: false, unread: false, running: false }, "idle"],
    ] as const)("resolves %j to %s so the most urgent status wins", (flags, expected) => {
      expect(resolveSessionStatus(flags)).toBe(expected);
    });
  });

  describe("mostUrgentStatus()", () => {
    it.each([
      [["running", "unread", "idle"], "unread"],
      [["running", "waiting", "unread"], "waiting"],
      [["idle", "running"], "running"],
      [["idle", "idle"], "idle"],
      [[], "idle"],
    ] as const)(
      "picks the most urgent of %j (waiting > unread > running) for https://github.com/Brevilabs/obsidian-copilot-private/issues/802",
      (statuses, expected) => {
        expect(mostUrgentStatus(statuses)).toBe(expected);
      }
    );
  });
});
