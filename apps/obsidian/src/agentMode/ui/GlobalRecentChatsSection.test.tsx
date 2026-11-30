import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { App, type Modal } from "obsidian";
import { GlobalRecentChatsSection } from "@/agentMode/ui/GlobalRecentChatsSection";
import { simulateMenuExitAnimation } from "@/agentMode/ui/testing/menuExitAnimation";
import { AppContext } from "@/context";
import { buildNativeChatId } from "@/utils/nativeChatId";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";

const mockOpenedModals: Modal[] = [];

jest.mock("obsidian", () => {
  const obsidianMock = jest.requireActual("obsidian");
  class OpenableModal extends obsidianMock.Modal {
    constructor(app: unknown) {
      super(app);
      delete this.onOpen;
      delete this.onClose;
      this.setTitle = (title: string) => this.titleEl.setText(title);
      this.contentEl.empty = () => this.contentEl.replaceChildren();
      this.open = () => {
        mockOpenedModals.push(this as unknown as Modal);
        document.body.appendChild(this.containerEl);
        this.onOpen();
      };
      this.close = jest.fn(() => {
        this.onClose();
        this.containerEl.remove();
      });
    }
  }
  return { ...obsidianMock, Modal: OpenableModal };
});

type SectionItems = React.ComponentProps<typeof GlobalRecentChatsSection>["items"];

const noop = async () => {};
const unsettledBookmarkState = () => new Promise<never>(() => {});

type SectionProps = Partial<React.ComponentProps<typeof GlobalRecentChatsSection>> & {
  openChatIds?: ReadonlySet<string>;
  onCloseSession?: (id: string) => Promise<void>;
  app?: App;
};

function renderSection(props: SectionProps = {}) {
  const view = render(sectionElement(props));
  return { ...view, rerender: (next: SectionProps) => view.rerender(sectionElement(next)) };
}

function sectionElement(props: SectionProps) {
  return (
    <AppContext.Provider value={props.app ?? new App()}>
      <GlobalRecentChatsSection
        {...{ openChatIds: props.openChatIds, onCloseSession: props.onCloseSession }}
        items={props.items ?? []}
        variant={props.variant}
        title={props.title}
        runningChatIds={props.runningChatIds}
        attentionChatIds={props.attentionChatIds}
        projectNamesById={props.projectNamesById}
        sortStrategy={props.sortStrategy}
        getIcon={props.getIcon}
        searchPlaceholder={props.searchPlaceholder}
        emptyState={props.emptyState}
        onLoadChat={props.onLoadChat ?? noop}
        onUpdateTitle={props.onUpdateTitle ?? noop}
        onDeleteChat={props.onDeleteChat ?? noop}
        onOpenSourceFile={props.onOpenSourceFile ?? noop}
        onCopyChatLink={props.onCopyChatLink ?? noop}
        onSetChatPinned={props.onSetChatPinned ?? noop}
        onSetChatArchived={props.onSetChatArchived ?? noop}
        onDeleteChats={props.onDeleteChats ?? noop}
        onArchiveChats={props.onArchiveChats ?? noop}
        onViewArchived={props.onViewArchived}
        view={props.view}
        onViewChange={props.onViewChange ?? (() => {})}
        onMarkRead={props.onMarkRead ?? noop}
        waitingChatIds={props.waitingChatIds}
        getTeammate={props.getTeammate}
        resolveImageSrc={props.resolveImageSrc ?? ((image) => image)}
        onOpenFile={props.onOpenFile ?? (() => {})}
        getChatBookmarkState={props.getChatBookmarkState ?? unsettledBookmarkState}
        onSetChatBookmarked={props.onSetChatBookmarked ?? noop}
      />
    </AppContext.Provider>
  );
}

function rowFor(title: string): HTMLElement {
  const row = screen.getByText(title).closest<HTMLElement>('[role="button"]');
  if (!row) throw new Error(`No row for ${title}`);
  return row;
}

function moreActionsButton(title: string): HTMLElement {
  return within(rowFor(title)).getByRole("button", { name: "More actions" });
}

function openMenuFromButton(title: string): HTMLElement {
  fireEvent.pointerDown(moreActionsButton(title), { button: 0, ctrlKey: false });
  return screen.getByRole("menu");
}

function menuEntries(menu: HTMLElement): string[] {
  return Array.from(menu.querySelectorAll('[role="menuitem"], [role="separator"]')).map((entry) =>
    entry.getAttribute("role") === "separator" ? "---" : (entry.textContent ?? "")
  );
}

function chooseMenuItem(menu: HTMLElement, title: string): void {
  fireEvent.click(within(menu).getByRole("menuitem", { name: title }));
}

function lastModal(): Modal {
  const modal = mockOpenedModals.at(-1);
  if (!modal) throw new Error("No modal was opened");
  return modal;
}

function rowTitles(): string[] {
  return screen
    .getAllByRole("button")
    .filter((element) => element.getAttribute("tabindex") === "0")
    .map((row) => row.querySelector("[title]")?.getAttribute("title") ?? "");
}

function queryAttentionDot(container: HTMLElement): Element | null {
  return container.querySelector(".tw-bg-interactive-accent");
}

function makeItem(
  id: string,
  overrides: Partial<React.ComponentProps<typeof GlobalRecentChatsSection>["items"][number]> = {}
): React.ComponentProps<typeof GlobalRecentChatsSection>["items"][number] {
  return {
    id,
    title: `Chat ${id}`,
    createdAt: new Date(),
    lastAccessedAt: new Date(),
    ...overrides,
  };
}

function makeRecentItems(prefix: string, count: number): SectionItems {
  const now = Date.now();
  return Array.from({ length: count }, (_, index) =>
    makeItem(`${prefix}-${index}`, {
      createdAt: new Date(now - index),
      lastAccessedAt: new Date(now - index),
    })
  );
}

describe("GlobalRecentChatsSection", () => {
  beforeAll(() => {
    (window as unknown as { activeDocument: Document }).activeDocument = window.document;
    if (!("PointerEvent" in window)) {
      (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
    }
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  const originalObserver = window.IntersectionObserver;
  let callback: IntersectionObserverCallback;
  const observer = { disconnect: jest.fn(), observe: jest.fn() } as unknown as IntersectionObserver;
  const intersect = () =>
    callback([{ isIntersecting: true } as IntersectionObserverEntry], observer);

  beforeEach(() => {
    window.IntersectionObserver = jest.fn((nextCallback: IntersectionObserverCallback) => {
      callback = nextCallback;
      return observer;
    });
  });
  afterEach(() => {
    window.IntersectionObserver = originalObserver;
    jest.restoreAllMocks();
    mockOpenedModals.splice(0).forEach((modal) => modal.containerEl.remove());
  });

  describe("GlobalRecentChatsSection()", () => {
    it("shows the icon the home gives a chat, such as its agent's face, and the chat's backend icon otherwise (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", () => {
      const Face = () => <img alt="Coco's face" />;
      renderSection({
        items: [makeItem("coco", { agent: "coco" }), makeItem("copilot")],
        getIcon: (item) => (item.agent === "coco" ? Face : undefined),
      });

      expect(
        within(rowFor("Chat coco")).queryByRole("img", { name: "Coco's face" })
      ).not.toBeNull();
      expect(within(rowFor("Chat copilot")).queryByRole("img")).toBeNull();
    });

    it("names whose chats the search covers (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", () => {
      renderSection({ items: [makeItem("a")], searchPlaceholder: "Search chats with Coco..." });

      expect(screen.getByPlaceholderText("Search chats with Coco...")).not.toBeNull();
    });

    it("explains an empty list with the note the home gives, and still says when a search matches nothing (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", () => {
      const { unmount } = renderSection({ emptyState: <span>No chats with Nora yet.</span> });
      expect(screen.getByText("No chats with Nora yet.")).not.toBeNull();
      expect(screen.queryByRole("searchbox")).toBeNull();
      unmount();

      renderSection({ items: [makeItem("a")], emptyState: <span>No chats with Nora yet.</span> });
      fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
        target: { value: "zzz" },
      });
      expect(screen.getByText("No matching chats")).not.toBeNull();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/429 shows open sessions and retains saved chats after close", async () => {
      const onLoadChat = jest.fn(noop);
      const onDeleteChat = jest.fn(noop);
      const onCloseSession = jest.fn(noop);
      renderSection({
        items: [makeItem("idle"), makeItem("running"), makeItem("closed")],
        openChatIds: new Set(["idle", "running"]),
        runningChatIds: new Set(["running"]),
        onCloseSession,
        onLoadChat,
        onDeleteChat,
      });
      const liveDots = screen.getAllByLabelText("Running");
      expect(liveDots).toHaveLength(2);
      expect(liveDots[0].parentElement?.getAttribute("title")).toBe("Running");
      expect(screen.getByLabelText("Responding")).toBeTruthy();
      const buttons = screen.getAllByRole("button", { name: "Shut down" });
      expect(buttons).toHaveLength(2);
      fireEvent.keyDown(buttons[0], { key: "Enter" });
      await act(async () => {
        fireEvent.click(buttons[0]);
      });
      expect(onCloseSession).toHaveBeenCalledTimes(1);
      expect(onLoadChat).not.toHaveBeenCalled();
      expect(onDeleteChat).not.toHaveBeenCalled();
      expect(screen.getByText("Chat idle")).toBeTruthy();
    });

    it("defaults to the global empty-state copy", () => {
      renderSection();
      expect(screen.getByText("No recent chats")).toBeTruthy();
    });

    it("uses project-scoped empty-state copy in the project variant", () => {
      renderSection({ variant: "project" });
      expect(screen.getByText("No chats in this project yet")).toBeTruthy();
    });

    it("applies the optional title as the section's accessible label", () => {
      renderSection({ variant: "project", title: "Project Chats" });
      expect(screen.getByLabelText("Project Chats")).toBeTruthy();
    });

    it("renders a running spinner instead of the time for a backgrounded session", () => {
      const item = makeItem("running-1");
      renderSection({ items: [item], runningChatIds: new Set([item.id]) });
      expect(screen.getByLabelText("Responding")).toBeTruthy();
      expect(screen.queryByText("now")).toBeNull();
    });

    it("renders the relative time (no spinner) when the session is not running", () => {
      const item = makeItem("idle-1");
      renderSection({ items: [item], runningChatIds: new Set() });
      expect(screen.queryByLabelText("Responding")).toBeNull();
      expect(screen.getByText("now")).toBeTruthy();
    });

    it("shows the attention dot from the live set even when the item snapshot lacks it", () => {
      const item = makeItem("done-live");
      expect(item.needsAttention).toBeUndefined();
      const { container } = renderSection({
        items: [item],
        attentionChatIds: new Set([item.id]),
      });
      expect(queryAttentionDot(container)).not.toBeNull();
    });

    it("shows no attention dot when neither the snapshot nor the live set flags it", () => {
      const item = makeItem("plain-1");
      const { container } = renderSection({ items: [item], attentionChatIds: new Set() });
      expect(queryAttentionDot(container)).toBeNull();
    });

    it("shows a project badge beside project-scoped chats on the global landing", () => {
      const item = makeItem("project-chat", { projectId: "project-1" });
      renderSection({
        items: [item],
        projectNamesById: { "project-1": "Product research" },
      });

      const badge = screen.getByLabelText("Project: Product research");
      const timestamp = screen.getByTitle(new Date(item.lastAccessedAt).toLocaleString());
      const title = screen.getByText(item.title);
      expect(badge.textContent).toBe("Product research");
      expect(badge.getAttribute("title")).toBe("Product research");
      expect(badge.parentElement).toBe(timestamp.parentElement);
      expect(title.nextElementSibling).toBe(badge.parentElement);
    });

    it("omits project badges for global chats, unknown projects, and project landings", () => {
      const { unmount } = renderSection({
        variant: "project",
        items: [makeItem("project-chat", { projectId: "project-1" })],
        projectNamesById: { "project-1": "Product research" },
      });
      expect(screen.queryByLabelText("Project: Product research")).toBeNull();
      unmount();

      renderSection({
        items: [makeItem("global-chat"), makeItem("unknown-project", { projectId: "missing" })],
        projectNamesById: { "project-1": "Product research" },
      });
      expect(screen.queryByLabelText(/^Project:/)).toBeNull();
    });

    it("uses an explicit ellipsis contract while preserving the full title for hover", () => {
      const title = "Do a research on Mobbin that explains how people express their app value";
      renderSection({ items: [makeItem("long-title", { title })] });

      const titleElement = screen.getByText(title);
      expect(titleElement.classList.contains("tw-block")).toBe(true);
      expect(titleElement.classList.contains("tw-truncate")).toBe(true);
      expect(titleElement.getAttribute("title")).toBe(title);
    });

    it("renders every chat in the existing scroll region without a View-all trigger", () => {
      const items = Array.from({ length: 12 }, (_, i) => makeItem(`overflow-${i}`));
      const { container } = renderSection({ items });
      expect(screen.getAllByText(/^Chat overflow-/)).toHaveLength(12);
      expect(screen.queryByText("View all chats")).toBeNull();

      const scrollRegion = container.querySelector(
        "[data-radix-scroll-area-viewport]"
      )?.parentElement;
      expect(scrollRegion?.classList.contains("tw-min-h-0")).toBe(true);
      expect(scrollRegion?.classList.contains("tw-flex-1")).toBe(true);
      expect(scrollRegion?.classList.contains("tw-max-h-56")).toBe(false);
    });

    it("renders project badges for every chat in the global scroll region", () => {
      const items = Array.from({ length: 11 }, (_, i) =>
        makeItem(`project-overflow-${i}`, { projectId: "project-1" })
      );
      renderSection({
        items,
        projectNamesById: { "project-1": "Product research" },
      });

      expect(screen.getAllByLabelText("Project: Product research")).toHaveLength(11);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3040 finds an older chat beyond the initial rendered batch", () => {
      const items = makeRecentItems("search", 120);
      renderSection({ items });
      expect(screen.queryByText("Chat search-100")).toBeNull();

      fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
        target: { value: "Chat search-100" },
      });

      expect(screen.getByText("Chat search-100")).toBeTruthy();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3040 honors the saved name and created chat-history sort strategies", () => {
      const items = [
        makeItem("alpha", {
          title: "Alpha",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          lastAccessedAt: new Date("2026-01-03T00:00:00Z"),
        }),
        makeItem("zulu", {
          title: "Zulu",
          createdAt: new Date("2026-01-02T00:00:00Z"),
          lastAccessedAt: new Date("2026-01-01T00:00:00Z"),
        }),
      ];

      const { unmount } = renderSection({ items, sortStrategy: "name" });
      expect(screen.getAllByText(/^(Alpha|Zulu)$/).map((element) => element.textContent)).toEqual([
        "Alpha",
        "Zulu",
      ]);
      unmount();

      renderSection({ items, sortStrategy: "created" });
      expect(screen.getAllByText(/^(Alpha|Zulu)$/).map((element) => element.textContent)).toEqual([
        "Zulu",
        "Alpha",
      ]);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3040 renders at most 50 chats before the user scrolls", () => {
      const items = makeRecentItems("paged", 120);
      renderSection({ items });

      expect(screen.getAllByText(/^Chat paged-/)).toHaveLength(50);
      expect(screen.queryByText("Chat paged-50")).toBeNull();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3040 appends 50 chats when the scroll sentinel enters view", () => {
      const items = makeRecentItems("paged", 120);
      renderSection({ items });

      act(() => intersect());

      expect(screen.getAllByText(/^Chat paged-/)).toHaveLength(100);
      expect(screen.getByText("Chat paged-50")).toBeTruthy();
      expect(screen.queryByText("Chat paged-100")).toBeNull();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3040 resets a new search to the first 50 matching chats", () => {
      const items = makeRecentItems("search-page", 120);
      renderSection({ items });
      act(() => intersect());
      expect(screen.getAllByText(/^Chat search-page-/)).toHaveLength(100);

      fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
        target: { value: "Chat search-page" },
      });

      expect(screen.getAllByText(/^Chat search-page-/)).toHaveLength(50);
    });

    it("shows only Pin chat, Open chat note, and More actions when hovering a saved chat whose session is closed", () => {
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })] });

      const actions = within(rowFor("Saved chat"))
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));

      expect(actions).toEqual(["Pin chat", "Open chat note", "More actions"]);
    });

    it("leads the hover actions with Shut down when the chat's session is open", () => {
      renderSection({
        items: [makeItem("chats/open.md", { title: "Open chat" })],
        openChatIds: new Set(["chats/open.md"]),
        onCloseSession: noop,
      });

      const actions = within(rowFor("Open chat"))
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));

      expect(actions).toEqual(["Pin chat", "Shut down", "Open chat note", "More actions"]);
    });

    it("pins an unpinned chat from its Pin chat action without opening it", async () => {
      const onSetChatPinned = jest.fn(noop);
      const onLoadChat = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        onSetChatPinned,
        onLoadChat,
      });

      await act(async () => {
        fireEvent.click(within(rowFor("Saved chat")).getByRole("button", { name: "Pin chat" }));
      });

      expect(onSetChatPinned).toHaveBeenCalledWith("chats/saved.md", true);
      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it("leads the hover actions with Unpin chat for a pinned chat and unpins it", async () => {
      const onSetChatPinned = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/pinned.md", { title: "Pinned chat", pinnedAt: 5_000 })],
        onSetChatPinned,
      });
      const row = rowFor("Pinned chat");

      expect(within(row).getAllByRole("button")[0].getAttribute("aria-label")).toBe("Unpin chat");
      await act(async () => {
        fireEvent.click(within(row).getByRole("button", { name: "Unpin chat" }));
      });

      expect(onSetChatPinned).toHaveBeenCalledWith("chats/pinned.md", false);
    });

    it.each([
      ["Pin chat", "an unpinned", undefined, true],
      ["Unpin chat", "a pinned", 5_000, false],
    ])(
      "offers %s in the menu for %s chat and sets its pinned state",
      async (menuItem, _state, pinnedAt, pinned) => {
        const onSetChatPinned = jest.fn(noop);
        renderSection({
          items: [makeItem("chats/saved.md", { title: "Saved chat", pinnedAt })],
          onSetChatPinned,
        });

        const menu = openMenuFromButton("Saved chat");
        await act(async () => chooseMenuItem(menu, menuItem));

        expect(onSetChatPinned).toHaveBeenCalledWith("chats/saved.md", pinned);
      }
    );

    it("https://github.com/logancyang/obsidian-copilot/issues/3195 lists pinned chats first with the newest pin on top, then the other chats in the saved sort order", () => {
      renderSection({
        items: [
          makeItem("recent", { title: "Recent", lastAccessedAt: new Date(9_000) }),
          makeItem("first-pin", {
            title: "First pin",
            lastAccessedAt: new Date(8_000),
            pinnedAt: 1_000,
          }),
          makeItem("older", { title: "Older", lastAccessedAt: new Date(2_000) }),
          makeItem("second-pin", {
            title: "Second pin",
            lastAccessedAt: new Date(1_000),
            pinnedAt: 2_000,
          }),
        ],
      });

      expect(rowTitles()).toEqual(["Second pin", "First pin", "Recent", "Older"]);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3195 keeps pinned chats in pin order while the other chats follow a changed sort strategy", () => {
      const items = [
        makeItem("zulu-pin", { title: "Zulu pin", pinnedAt: 2_000 }),
        makeItem("alpha-pin", { title: "Alpha pin", pinnedAt: 1_000 }),
        makeItem("zulu", { title: "Zulu", lastAccessedAt: new Date(9_000) }),
        makeItem("alpha", { title: "Alpha", lastAccessedAt: new Date(1_000) }),
      ];

      renderSection({ items, sortStrategy: "name" });

      expect(rowTitles()).toEqual(["Zulu pin", "Alpha pin", "Alpha", "Zulu"]);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3195 renders every pinned chat in the first batch even when it is the least recently used", () => {
      renderSection({
        items: [
          ...makeRecentItems("paged", 60),
          makeItem("stale-pin", {
            title: "Stale pin",
            lastAccessedAt: new Date(0),
            pinnedAt: 1_000,
          }),
        ],
      });

      expect(rowTitles()[0]).toBe("Stale pin");
    });

    it("separates pinned chats from the other chats with a divider only when both groups have chats", () => {
      const { unmount } = renderSection({
        items: [makeItem("pinned", { pinnedAt: 1_000 }), makeItem("unpinned")],
      });
      expect(screen.getAllByRole("separator")).toHaveLength(1);
      unmount();

      renderSection({ items: [makeItem("pinned", { pinnedAt: 1_000 })] });
      expect(screen.queryByRole("separator")).toBeNull();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3195 keeps matching pinned chats above the divider while searching and drops the divider when no unpinned chat matches", () => {
      renderSection({
        items: [
          makeItem("plan-pinned", {
            title: "Plan launch",
            lastAccessedAt: new Date(1_000),
            pinnedAt: 1_000,
          }),
          makeItem("plan-unpinned", { title: "Plan budget", lastAccessedAt: new Date(9_000) }),
          makeItem("notes", { title: "Meeting notes", pinnedAt: 2_000 }),
        ],
      });
      const search = screen.getByPlaceholderText("Search chats...");

      fireEvent.change(search, { target: { value: "plan" } });
      expect(rowTitles()).toEqual(["Plan launch", "Plan budget"]);
      expect(screen.getAllByRole("separator")).toHaveLength(1);

      fireEvent.change(search, { target: { value: "launch" } });
      expect(rowTitles()).toEqual(["Plan launch"]);
      expect(screen.queryByRole("separator")).toBeNull();
    });

    it("lists every action, including the hover-strip ones, with a warning-styled Delete in the More actions menu", () => {
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })] });

      const menu = openMenuFromButton("Saved chat");

      expect(menuEntries(menu)).toEqual([
        "Pin chat",
        "Open chat note",
        "Rename",
        "Copy chat link",
        "---",
        "Archive chat",
        "Delete",
      ]);
      expect(within(menu).getByRole("menuitem", { name: "Delete" }).className).toContain(
        "tw-text-error"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 archives the chosen chat when Archive chat is selected from the menu, without opening it", async () => {
      const onSetChatArchived = jest.fn(noop);
      const onLoadChat = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        onSetChatArchived,
        onLoadChat,
      });

      const menu = openMenuFromButton("Saved chat");
      await act(async () => {
        chooseMenuItem(menu, "Archive chat");
      });

      expect(onSetChatArchived).toHaveBeenCalledWith("chats/saved.md", true);
      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 offers Archive chat for a pinned chat too", () => {
      renderSection({
        items: [makeItem("chats/pinned.md", { title: "Pinned chat", pinnedAt: 5_000 })],
      });

      expect(menuEntries(openMenuFromButton("Pinned chat"))).toContain("Archive chat");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 opens the archived chats from a View archived button below the list", () => {
      const onViewArchived = jest.fn();
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        onViewArchived,
      });

      fireEvent.click(screen.getByRole("button", { name: "View archived" }));

      expect(onViewArchived).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 still offers View archived when every chat is archived and the list is empty", () => {
      renderSection({ items: [], onViewArchived: jest.fn() });

      expect(screen.getByText("No recent chats")).toBeTruthy();
      expect(screen.getByRole("button", { name: "View archived" })).toBeTruthy();
    });

    it("shows no View archived button when the host provides no archive viewer", () => {
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })] });

      expect(screen.queryByRole("button", { name: "View archived" })).toBeNull();
    });

    it("adds Shut down above Delete in the menu when the chat's session is open", () => {
      renderSection({
        items: [makeItem("chats/open.md", { title: "Open chat" })],
        openChatIds: new Set(["chats/open.md"]),
        onCloseSession: noop,
      });

      expect(menuEntries(openMenuFromButton("Open chat"))).toEqual([
        "Pin chat",
        "Open chat note",
        "Rename",
        "Copy chat link",
        "---",
        "Archive chat",
        "Shut down",
        "Delete",
      ]);
    });

    it("adds Add to bookmarks above the separator once a saved chat's bookmark state loads", async () => {
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        getChatBookmarkState: async () => "not-bookmarked",
      });

      const menu = openMenuFromButton("Saved chat");
      await within(menu).findByRole("menuitem", { name: "Add to bookmarks" });

      expect(menuEntries(menu)).toEqual([
        "Pin chat",
        "Open chat note",
        "Rename",
        "Copy chat link",
        "Add to bookmarks",
        "---",
        "Archive chat",
        "Delete",
      ]);
    });

    it("opens the chosen chat's saved note when Open chat note is selected from the menu", () => {
      const onOpenSourceFile = jest.fn(noop);
      const onLoadChat = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        onOpenSourceFile,
        onLoadChat,
      });

      chooseMenuItem(openMenuFromButton("Saved chat"), "Open chat note");

      expect(onOpenSourceFile).toHaveBeenCalledWith("chats/saved.md");
      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it("closes the chosen chat's session when Shut down is selected from the menu", async () => {
      const onCloseSession = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/open.md", { title: "Open chat" })],
        openChatIds: new Set(["chats/open.md"]),
        onCloseSession,
      });

      const menu = openMenuFromButton("Open chat");
      await act(async () => chooseMenuItem(menu, "Shut down"));

      expect(onCloseSession).toHaveBeenCalledWith("chats/open.md");
    });

    it("bookmarks the chosen chat under its title when Add to bookmarks is selected", async () => {
      const onSetChatBookmarked = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        getChatBookmarkState: async () => "not-bookmarked",
        onSetChatBookmarked,
      });

      const menu = openMenuFromButton("Saved chat");
      fireEvent.click(await within(menu).findByRole("menuitem", { name: "Add to bookmarks" }));

      expect(onSetChatBookmarked).toHaveBeenCalledWith("chats/saved.md", "Saved chat", true);
    });

    it("offers Remove from bookmarks for a bookmarked chat and removes its bookmark when selected", async () => {
      const onSetChatBookmarked = jest.fn(noop);
      const getChatBookmarkState = jest.fn(async () => "bookmarked" as const);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        getChatBookmarkState,
        onSetChatBookmarked,
      });

      const menu = openMenuFromButton("Saved chat");
      fireEvent.click(await within(menu).findByRole("menuitem", { name: "Remove from bookmarks" }));

      expect(getChatBookmarkState).toHaveBeenCalledWith("chats/saved.md");
      expect(menuEntries(menu)).not.toContain("Add to bookmarks");
      expect(onSetChatBookmarked).toHaveBeenCalledWith("chats/saved.md", "Saved chat", false);
    });

    it("opens the menu from the More actions button without opening the chat", () => {
      const onLoadChat = jest.fn(noop);
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })], onLoadChat });

      openMenuFromButton("Saved chat");

      expect(moreActionsButton("Saved chat").getAttribute("aria-expanded")).toBe("true");
      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/693 opens the menu in the row's own window when another window is active", () => {
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })] });
      const otherWindowDocument = document.implementation.createHTMLDocument();
      const globals = window as unknown as { activeDocument: Document };
      globals.activeDocument = otherWindowDocument;
      try {
        openMenuFromButton("Saved chat");
      } finally {
        globals.activeDocument = document;
      }

      expect(otherWindowDocument.querySelector('[role="menu"]')).toBeNull();
    });

    it("opens the same menu instead of the browser menu when the row is right-clicked", () => {
      const onLoadChat = jest.fn(noop);
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })], onLoadChat });

      const notPrevented = fireEvent.contextMenu(rowFor("Saved chat"));

      expect(notPrevented).toBe(false);
      expect(menuEntries(screen.getByRole("menu"))).toContain("Rename");
      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/693 keeps the hover actions shown in place of the time while the menu is open", () => {
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })] });

      openMenuFromButton("Saved chat");

      expect(moreActionsButton("Saved chat").parentElement?.className).toMatch(/(^| )tw-flex( |$)/);
      expect(within(rowFor("Saved chat")).getByText(/ago|now/).className).toMatch(
        /(^| )tw-hidden( |$)/
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/693 does not open the chat when a menu item is chosen", () => {
      const onLoadChat = jest.fn(noop);
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })], onLoadChat });

      chooseMenuItem(openMenuFromButton("Saved chat"), "Copy chat link");

      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/802 removes the menu as soon as an item is chosen instead of animating it out after its More actions anchor is hidden", () => {
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })] });
      const exitAnimation = simulateMenuExitAnimation();
      try {
        chooseMenuItem(openMenuFromButton("Saved chat"), "Copy chat link");

        expect(document.querySelector('[role="menu"]')).toBeNull();
      } finally {
        exitAnimation.mockRestore();
      }
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/693 leaves Open chat note out for a chat with no saved note", () => {
      const nativeId = buildNativeChatId("opencode", "session-1");
      renderSection({ items: [makeItem(nativeId, { title: "Native chat" })] });

      const menu = openMenuFromButton("Native chat");

      expect(menuEntries(menu)).not.toContain("Open chat note");
      expect(
        within(rowFor("Native chat")).queryByRole("button", { name: "Open chat note" })
      ).toBeNull();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/699 offers Copy chat link for a chat with no saved note and copies it by that chat's id", () => {
      const nativeId = buildNativeChatId("opencode", "session-1");
      const onCopyChatLink = jest.fn(noop);
      renderSection({ items: [makeItem(nativeId, { title: "Native chat" })], onCopyChatLink });

      chooseMenuItem(openMenuFromButton("Native chat"), "Copy chat link");

      expect(onCopyChatLink).toHaveBeenCalledWith(nativeId);
    });

    it("copies the link of the chosen chat when Copy chat link is selected", () => {
      const onCopyChatLink = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        onCopyChatLink,
      });

      chooseMenuItem(openMenuFromButton("Saved chat"), "Copy chat link");

      expect(onCopyChatLink).toHaveBeenCalledWith("chats/saved.md");
    });

    it("renames the chat from a Rename chat dialog prefilled with its current title", async () => {
      const onUpdateTitle = jest.fn(noop);
      renderSection({
        items: [makeItem("chats/saved.md", { title: "Saved chat" })],
        onUpdateTitle,
      });

      const menu = openMenuFromButton("Saved chat");
      act(() => chooseMenuItem(menu, "Rename"));
      const dialog = lastModal();
      const field = within(dialog.contentEl).getByRole("textbox", { name: "Chat title" });
      expect(dialog.titleEl.textContent).toBe("Rename chat");
      expect(field).toHaveProperty("value", "Saved chat");
      fireEvent.change(field, { target: { value: "Launch checklist" } });
      await act(async () => {
        fireEvent.click(within(dialog.contentEl).getByRole("button", { name: "Save" }));
      });

      expect(onUpdateTitle).toHaveBeenCalledWith("chats/saved.md", "Launch checklist");
      expect(dialog.close).toHaveBeenCalled();
    });

    it("deletes the chat after the user confirms in the Delete chat dialog", async () => {
      const onDeleteChat = jest.fn(noop);
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })], onDeleteChat });

      const menu = openMenuFromButton("Saved chat");
      act(() => chooseMenuItem(menu, "Delete"));
      const dialog = lastModal();
      expect(dialog.titleEl.textContent).toBe("Delete chat");
      expect(within(dialog.contentEl).getByText("Delete this chat from Copilot?")).toBeTruthy();
      await act(async () => {
        fireEvent.click(within(dialog.contentEl).getByRole("button", { name: "Delete" }));
      });

      expect(onDeleteChat).toHaveBeenCalledWith("chats/saved.md");
    });

    it("keeps the chat when the Delete chat dialog is cancelled", () => {
      const onDeleteChat = jest.fn(noop);
      renderSection({ items: [makeItem("chats/saved.md", { title: "Saved chat" })], onDeleteChat });

      const menu = openMenuFromButton("Saved chat");
      act(() => chooseMenuItem(menu, "Delete"));
      act(() => {
        fireEvent.click(within(lastModal().contentEl).getByRole("button", { name: "Cancel" }));
      });

      expect(onDeleteChat).not.toHaveBeenCalled();
      expect(screen.getByText("Saved chat")).toBeTruthy();
    });

    it.each([["claude", "Claude Code"]])(
      "https://github.com/logancyang/obsidian-copilot/issues/2888 says in the Delete chat dialog that the %s agent may keep its own copy",
      async (backendId, agent) => {
        renderSection({
          items: [makeItem("chats/agent__a.md", { title: "Agent chat", backendId })],
        });

        const menu = openMenuFromButton("Agent chat");
        act(() => chooseMenuItem(menu, "Delete"));

        expect(
          within(lastModal().contentEl).getByText(
            `Delete this chat from Copilot? ${agent} may keep its own copy of this conversation on this computer.`
          )
        ).toBeTruthy();
      }
    );

    it("refreshes once when the parent re-renders with the items that refresh produced", () => {
      const loadHistory = jest.fn(async () => {});
      const app = new App();
      const Parent = ({ items }: { items: SectionItems }) => (
        <AppContext.Provider value={app}>
          <GlobalRecentChatsSection
            items={items}
            onLoadChat={noop}
            onUpdateTitle={noop}
            onDeleteChat={noop}
            onOpenSourceFile={noop}
            onCopyChatLink={noop}
            onSetChatPinned={noop}
            onSetChatArchived={noop}
            onDeleteChats={noop}
            onArchiveChats={noop}
            onViewChange={() => {}}
            onMarkRead={noop}
            resolveImageSrc={(image) => image}
            onOpenFile={() => {}}
            getChatBookmarkState={async () => "unavailable"}
            onSetChatBookmarked={noop}
            onLoadHistory={safeAsyncHandler(loadHistory)}
          />
        </AppContext.Provider>
      );

      const { rerender } = render(<Parent items={[]} />);
      expect(loadHistory).toHaveBeenCalledTimes(1);

      rerender(<Parent items={[makeItem("loaded-1")]} />);
      rerender(<Parent items={[makeItem("loaded-1"), makeItem("loaded-2")]} />);

      expect(loadHistory).toHaveBeenCalledTimes(1);
    });

    const ISSUE = "https://github.com/logancyang/obsidian-copilot/issues/3553";
    const fourChats = () =>
      ["A", "B", "C", "D"].map((name, index) =>
        makeItem(`chats/${name}.md`, {
          title: `Chat ${name}`,
          backendId: "claude",
          lastAccessedAt: new Date(Date.parse("2026-11-01T12:00:00Z") - index * 60_000),
        })
      );

    it(`${ISSUE} selects chats with Cmd-click and Shift-click without opening them`, () => {
      const onLoadChat = jest.fn(noop);
      renderSection({ items: fourChats(), onLoadChat });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat C"), { shiftKey: true });
      fireEvent.contextMenu(rowFor("Chat B"));

      expect(onLoadChat).not.toHaveBeenCalled();
      expect(menuEntries(screen.getByRole("menu"))).toEqual(["Archive 3 chats", "Delete 3 chats"]);
    });

    it(`${ISSUE} deletes every selected chat after the user confirms in the Delete chats dialog`, async () => {
      const onDeleteChats = jest.fn(noop);
      renderSection({ items: fourChats(), onDeleteChats });

      fireEvent.click(rowFor("Chat B"), { ctrlKey: true });
      fireEvent.click(rowFor("Chat D"), { ctrlKey: true });
      fireEvent.contextMenu(rowFor("Chat D"));
      act(() => chooseMenuItem(screen.getByRole("menu"), "Delete 2 chats"));
      const dialog = lastModal();
      expect(dialog.titleEl.textContent).toBe("Delete 2 chats");
      expect(
        within(dialog.contentEl).getByText(
          "Delete 2 chats from Copilot? Their agents may keep their own copies of these conversations on this computer."
        )
      ).toBeTruthy();
      await act(async () => {
        fireEvent.click(within(dialog.contentEl).getByRole("button", { name: "Delete" }));
      });

      expect(onDeleteChats).toHaveBeenCalledWith(["chats/B.md", "chats/D.md"]);
    });

    it(`${ISSUE} archives every selected chat after the user confirms in the Archive chats dialog`, async () => {
      const onArchiveChats = jest.fn(noop);
      renderSection({ items: fourChats(), onArchiveChats });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { shiftKey: true });
      fireEvent.contextMenu(rowFor("Chat A"));
      act(() => chooseMenuItem(screen.getByRole("menu"), "Archive 2 chats"));
      const dialog = lastModal();
      expect(dialog.titleEl.textContent).toBe("Archive 2 chats");
      await act(async () => {
        fireEvent.click(within(dialog.contentEl).getByRole("button", { name: "Archive" }));
      });

      expect(onArchiveChats).toHaveBeenCalledWith(["chats/A.md", "chats/B.md"]);
    });

    it(`${ISSUE} keeps every selected chat when the Delete chats dialog is cancelled`, () => {
      const onDeleteChats = jest.fn(noop);
      renderSection({ items: fourChats(), onDeleteChats });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { metaKey: true });
      fireEvent.contextMenu(rowFor("Chat A"));
      act(() => chooseMenuItem(screen.getByRole("menu"), "Delete 2 chats"));
      act(() => {
        fireEvent.click(within(lastModal().contentEl).getByRole("button", { name: "Cancel" }));
      });

      expect(onDeleteChats).not.toHaveBeenCalled();
    });

    it(`${ISSUE} shows the single-chat menu for a right-clicked chat outside the selection and drops the selection`, () => {
      const onCopyChatLink = jest.fn(noop);
      renderSection({ items: fourChats(), onCopyChatLink });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { metaKey: true });
      fireEvent.contextMenu(rowFor("Chat D"));
      act(() => chooseMenuItem(screen.getByRole("menu"), "Copy chat link"));
      fireEvent.contextMenu(rowFor("Chat A"));

      expect(onCopyChatLink).toHaveBeenCalledWith("chats/D.md");
      expect(menuEntries(screen.getByRole("menu"))).toContain("Rename");
    });

    it(`${ISSUE} shows the single-chat menu when only one chat is selected`, () => {
      renderSection({ items: fourChats() });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.contextMenu(rowFor("Chat A"));

      expect(menuEntries(screen.getByRole("menu"))).toContain("Rename");
    });

    it(`${ISSUE} opens a plain-clicked chat and drops the selection`, () => {
      const onLoadChat = jest.fn(noop);
      renderSection({ items: fourChats(), onLoadChat });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { metaKey: true });
      fireEvent.click(rowFor("Chat C"));
      fireEvent.contextMenu(rowFor("Chat A"));

      expect(onLoadChat).toHaveBeenCalledWith("chats/C.md");
      expect(menuEntries(screen.getByRole("menu"))).toContain("Rename");
    });

    it(`${ISSUE} drops the selection on Escape`, () => {
      renderSection({ items: fourChats() });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { metaKey: true });
      fireEvent.keyDown(rowFor("Chat B"), { key: "Escape" });
      fireEvent.contextMenu(rowFor("Chat A"));

      expect(menuEntries(screen.getByRole("menu"))).toContain("Rename");
    });

    it(`${ISSUE} keeps the selection when Escape closes the selected chats menu`, () => {
      renderSection({ items: fourChats() });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { metaKey: true });
      fireEvent.contextMenu(rowFor("Chat A"));
      fireEvent.keyDown(within(screen.getByRole("menu")).getAllByRole("menuitem")[0], {
        key: "Escape",
      });
      fireEvent.contextMenu(rowFor("Chat B"));

      expect(menuEntries(screen.getAllByRole("menu").at(-1)!)).toEqual([
        "Archive 2 chats",
        "Delete 2 chats",
      ]);
    });

    it(`${ISSUE} drops the selection when the search changes`, () => {
      renderSection({ items: fourChats() });

      fireEvent.click(rowFor("Chat A"), { metaKey: true });
      fireEvent.click(rowFor("Chat B"), { metaKey: true });
      fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
        target: { value: "Chat" },
      });
      fireEvent.contextMenu(rowFor("Chat A"));

      expect(menuEntries(screen.getByRole("menu"))).toContain("Rename");
    });
    const ATTENTION_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1061";
    const REPLY_AT = Date.parse("2026-11-30T12:00:00Z");
    const attentionChats = (): SectionItems => [
      makeItem("chats/older.md", {
        title: "Older reply",
        unread: true,
        lastReplyAt: REPLY_AT - 60 * 60_000,
        reply: { kind: "reply", text: "The draft is ready.", images: [] },
      }),
      makeItem("chats/read.md", { title: "Read chat", lastReplyAt: REPLY_AT }),
      makeItem("chats/newest.md", {
        title: "Newest reply",
        unread: true,
        lastReplyAt: REPLY_AT,
        reply: { kind: "reply", text: "I grouped the papers into four themes.", images: [] },
      }),
      makeItem("chats/waiting.md", {
        title: "Waiting chat",
        unread: true,
        lastReplyAt: REPLY_AT - 30 * 60_000,
        reply: { kind: "waiting", text: "Bash: touch notes.md", images: [] },
      }),
    ];
    const cardTitles = () =>
      Array.from(document.querySelectorAll("button[type=button] [title]"))
        .map((element) => element.getAttribute("title") ?? "")
        .filter((title) => title.length > 0 && !title.includes(":"));
    const needsAttentionRadio = () => screen.getByRole("radio", { name: /Needs attention/ });

    it(`lists only the unread chats under Needs attention, as cards with their reply, newest reply first (${ATTENTION_ISSUE})`, () => {
      renderSection({ items: attentionChats(), view: "needs-attention" });

      expect(cardTitles()).toEqual(["Newest reply", "Waiting chat", "Older reply"]);
      expect(screen.queryByText("Read chat")).toBeNull();
      expect(screen.getByText("I grouped the papers into four themes.")).toBeTruthy();
      expect(screen.getByText("Waiting for your approval:")).toBeTruthy();
    });

    it(`counts a chat flagged only by the live attention set as unread under Needs attention, ordered by its last use until its reply is saved (${ATTENTION_ISSUE})`, () => {
      renderSection({
        items: [
          ...attentionChats(),
          makeItem("chats/live.md", {
            title: "Live finish",
            lastAccessedAt: new Date(REPLY_AT + 60_000),
          }),
        ],
        attentionChatIds: new Set(["chats/live.md"]),
        view: "needs-attention",
      });

      expect(cardTitles()).toEqual(["Live finish", "Newest reply", "Waiting chat", "Older reply"]);
      expect(needsAttentionRadio().textContent).toBe("Needs attention 4");
    });

    it(`shows a dot and the unread count on Needs attention, and neither once nothing is unread (${ATTENTION_ISSUE})`, () => {
      const { unmount } = renderSection({ items: attentionChats() });
      expect(needsAttentionRadio().textContent).toBe("Needs attention 3");
      expect(needsAttentionRadio().querySelector("[data-unread-dot]")).not.toBeNull();
      unmount();

      renderSection({ items: [makeItem("chats/read.md", { title: "Read chat" })] });
      expect(needsAttentionRadio().textContent).toBe("Needs attention");
      expect(needsAttentionRadio().querySelector("[data-unread-dot]")).toBeNull();
    });

    it(`asks the home to switch views when the user chooses Needs attention or All in the Filter chats switch (${ATTENTION_ISSUE})`, () => {
      const onViewChange = jest.fn();
      const { unmount } = renderSection({ items: attentionChats(), onViewChange });
      expect(screen.getByRole("radiogroup", { name: "Filter chats" })).toBeTruthy();
      expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
      fireEvent.click(needsAttentionRadio());
      expect(onViewChange).toHaveBeenLastCalledWith("needs-attention");
      unmount();

      renderSection({ items: attentionChats(), view: "needs-attention", onViewChange });
      expect(needsAttentionRadio().getAttribute("aria-checked")).toBe("true");
      fireEvent.click(screen.getByRole("radio", { name: "All" }));
      expect(onViewChange).toHaveBeenLastCalledWith("all");
    });

    it(`opens the chat when its card is chosen (${ATTENTION_ISSUE})`, () => {
      const onLoadChat = jest.fn(noop);
      renderSection({ items: attentionChats(), view: "needs-attention", onLoadChat });

      fireEvent.click(screen.getByText("Newest reply"));

      expect(onLoadChat).toHaveBeenCalledWith("chats/newest.md");
    });

    it("opens a file the chat changed from its card without opening the chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/1064)", () => {
      const onLoadChat = jest.fn(noop);
      const onOpenFile = jest.fn();
      const items = attentionChats().map((item) =>
        item.id === "chats/newest.md"
          ? { ...item, changedFiles: [{ path: "Reading/Themes.md", status: "created" as const }] }
          : item
      );
      renderSection({ items, view: "needs-attention", onLoadChat, onOpenFile });

      fireEvent.click(screen.getByRole("button", { name: "Themes.md" }));

      expect(onOpenFile).toHaveBeenCalledWith("Reading/Themes.md");
      expect(onLoadChat).not.toHaveBeenCalled();
    });

    it(`marks one card read with Mark as read and archives one with Archive chat, offering no Mark as read on a chat waiting on the user (${ATTENTION_ISSUE})`, () => {
      const onMarkRead = jest.fn(async (_id: string) => {});
      const onSetChatArchived = jest.fn(noop);
      renderSection({
        items: attentionChats(),
        view: "needs-attention",
        waitingChatIds: new Set(["chats/waiting.md"]),
        onMarkRead,
        onSetChatArchived,
      });
      const card = (title: string) =>
        screen.getByText(title).closest("button")?.parentElement as HTMLElement;

      fireEvent.click(within(card("Newest reply")).getByRole("button", { name: "Mark as read" }));
      fireEvent.click(within(card("Older reply")).getByRole("button", { name: "Archive chat" }));

      expect(onMarkRead).toHaveBeenCalledWith("chats/newest.md");
      expect(onSetChatArchived).toHaveBeenCalledWith("chats/older.md", true);
      expect(
        within(card("Waiting chat")).queryByRole("button", { name: "Mark as read" })
      ).toBeNull();
    });

    it(`offers Mark all as read instead of View archived under Needs attention, marking every listed chat except one waiting on the user (${ATTENTION_ISSUE})`, async () => {
      const onMarkRead = jest.fn(async (_id: string) => {});
      renderSection({
        items: attentionChats(),
        view: "needs-attention",
        waitingChatIds: new Set(["chats/waiting.md"]),
        onMarkRead,
        onViewArchived: jest.fn(),
      });
      expect(screen.queryByRole("button", { name: "View archived" })).toBeNull();

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
      });

      expect(onMarkRead.mock.calls.map(([id]) => id).sort()).toEqual([
        "chats/newest.md",
        "chats/older.md",
      ]);
    });

    it(`moves focus to the Needs attention switch when the last focused card leaves or Mark all as read hides itself, so a keyboard user keeps their place (${ATTENTION_ISSUE})`, async () => {
      const lastCard = attentionChats().filter((item) => item.id === "chats/newest.md");
      const { rerender } = renderSection({ items: lastCard, view: "needs-attention" });
      screen.getByRole("button", { name: "Archive chat" }).focus();
      const readItem = { ...lastCard[0], unread: undefined };
      const rerenderWith = (items: SectionItems) => rerender({ items, view: "needs-attention" });

      rerenderWith([readItem]);
      expect(document.activeElement).toBe(needsAttentionRadio());

      rerenderWith(lastCard);
      const markAll = screen.getByRole("button", { name: "Mark all as read" });
      markAll.focus();
      await act(async () => {
        fireEvent.click(markAll);
      });
      rerenderWith([readItem]);
      expect(document.activeElement).toBe(needsAttentionRadio());
    });

    it(`offers View archived and not Mark all as read under All (${ATTENTION_ISSUE})`, () => {
      renderSection({ items: attentionChats(), view: "all", onViewArchived: jest.fn() });

      expect(screen.getByRole("button", { name: "View archived" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Mark all as read" })).toBeNull();
    });

    it(`hides Mark all as read when no listed chat can be marked read, as when the only one waits on the user (${ATTENTION_ISSUE})`, () => {
      renderSection({
        items: attentionChats().filter((item) => item.id === "chats/waiting.md"),
        view: "needs-attention",
        waitingChatIds: new Set(["chats/waiting.md"]),
      });

      expect(cardTitles()).toEqual(["Waiting chat"]);
      expect(screen.queryByRole("button", { name: "Mark all as read" })).toBeNull();
    });

    it(`says "Nothing needs you right now" when no chat is unread, and "No matching chats" when a search matches no unread chat (${ATTENTION_ISSUE})`, () => {
      const { unmount } = renderSection({
        items: [makeItem("chats/read.md", { title: "Read chat" })],
        view: "needs-attention",
      });
      expect(screen.getByText("Nothing needs you right now")).toBeTruthy();
      expect(screen.queryByText("Read chat")).toBeNull();
      expect(screen.queryByRole("button", { name: "Mark all as read" })).toBeNull();
      unmount();

      renderSection({ items: attentionChats(), view: "needs-attention" });
      fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
        target: { value: "older" },
      });
      expect(cardTitles()).toEqual(["Older reply"]);
      fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
        target: { value: "zzz" },
      });
      expect(screen.getByText("No matching chats")).toBeTruthy();
    });

    it(`shows each card's project and teammate on the global home and no project on a project's landing (${ATTENTION_ISSUE})`, () => {
      const items = [
        makeItem("chats/travel.md", {
          title: "Lisbon itinerary",
          projectId: "travel",
          agent: "maya",
          unread: true,
        }),
      ];
      const getTeammate = (item: SectionItems[number]) =>
        item.agent === "maya" ? { name: "Maya", faceSrc: "face:maya" } : undefined;
      const { unmount } = renderSection({
        items,
        view: "needs-attention",
        projectNamesById: { travel: "Travel" },
        getTeammate,
      });
      expect(screen.getByLabelText("Project: Travel")).toBeTruthy();
      expect(screen.getByText("Maya")).toBeTruthy();
      unmount();

      renderSection({
        items,
        variant: "project",
        view: "needs-attention",
        projectNamesById: { travel: "Travel" },
        getTeammate,
      });
      expect(screen.queryByLabelText("Project: Travel")).toBeNull();
      expect(cardTitles()).toEqual(["Lisbon itinerary"]);
    });

    it(`keeps every chat under All, with an unread chat's title bold and its icon dotted (${ATTENTION_ISSUE})`, () => {
      renderSection({ items: attentionChats(), view: "all" });

      expect(rowTitles()).toHaveLength(4);
      expect(screen.getByText("Older reply").className).toContain("tw-font-semibold");
      expect(queryAttentionDot(rowFor("Older reply"))).not.toBeNull();
      expect(screen.getByText("Read chat").className).not.toContain("tw-font-semibold");
      expect(queryAttentionDot(rowFor("Read chat"))).toBeNull();
    });

    it(`shows the full list with View archived and no switch while there are no chats, whatever view the home remembers (${ATTENTION_ISSUE})`, () => {
      renderSection({ items: [], view: "needs-attention", onViewArchived: jest.fn() });

      expect(screen.getByText("No recent chats")).toBeTruthy();
      expect(screen.queryByRole("radio", { name: /Needs attention/ })).toBeNull();
      expect(screen.getByRole("button", { name: "View archived" })).toBeTruthy();
    });
  });
});
