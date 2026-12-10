import { SessionsSidebarPanel } from "@/agentMode/navigator/ui/SessionsSidebarPanel";
import { dragByKeyboard, stackRowsVertically } from "@/agentMode/navigator/ui/testing/keyboardDrag";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import {
  inertChatActions,
  sidebarChat,
  sidebarProject,
} from "@/agentMode/navigator/ui/testing/sessionsSidebarFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { AppContext } from "@/context";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { App, Notice } from "obsidian";
import React, { useState } from "react";

const NONE: ReadonlySet<string> = new Set();

interface MockConfirm {
  title: string;
  onConfirm: () => unknown;
}
const mockConfirms: MockConfirm[] = [];

jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: class {
    title: string;
    onConfirm: () => unknown;
    constructor(_app: unknown, onConfirm: () => unknown, _content: unknown, title: string) {
      this.onConfirm = onConfirm;
      this.title = title;
    }
    open() {
      mockConfirms.push(this);
    }
  },
}));

function baseProps(
  overrides: Partial<React.ComponentProps<typeof SessionsSidebarPanel>> = {}
): React.ComponentProps<typeof SessionsSidebarPanel> {
  return {
    items: [],
    projects: [],
    expandedProjectIds: NONE,
    projectOrder: NONE,
    activeProjectId: "",
    activeChatIds: NONE,
    runningChatIds: NONE,
    waitingChatIds: NONE,
    attentionChatIds: NONE,
    openChatIds: NONE,
    collapsedGroups: NONE,
    onToggleGroup: jest.fn(),
    actions: inertChatActions({ getChatBookmarkState: () => new Promise<never>(() => {}) }),
    onNewChat: jest.fn(),
    onOpenChat: jest.fn(),
    onToggleProject: jest.fn(),
    onReorderProjects: jest.fn(),
    onOpenProject: jest.fn(),
    onCreateProject: jest.fn().mockResolvedValue(undefined),
    onProjectDeleted: jest.fn(),
    onClose: jest.fn(),
    onViewArchived: jest.fn(),
    resolveImageSrc: (image: string) => image,
    onOpenFile: jest.fn(),
    onMarkRead: jest.fn(),
    activityOn: false,
    onToggleActivity: jest.fn(),
    activityFilter: "all",
    onActivityFilterChange: jest.fn(),
    ...overrides,
  };
}

function PanelWithActivityState(props: React.ComponentProps<typeof SessionsSidebarPanel>) {
  const [activityOn, setActivityOn] = useState(props.activityOn);
  const [activityFilter, setActivityFilter] = useState(props.activityFilter);
  return (
    <SessionsSidebarPanel
      {...props}
      activityOn={activityOn}
      onToggleActivity={() => {
        props.onToggleActivity();
        setActivityOn((on) => !on);
      }}
      activityFilter={activityFilter}
      onActivityFilterChange={(filter) => {
        props.onActivityFilterChange(filter);
        setActivityFilter(filter);
      }}
    />
  );
}

function renderPanel(overrides: Partial<React.ComponentProps<typeof SessionsSidebarPanel>> = {}) {
  const props = baseProps(overrides);
  render(
    <AppContext.Provider value={new App()}>
      <PanelWithActivityState {...props} />
    </AppContext.Provider>
  );
  return props;
}

function section(name: string): HTMLElement {
  return screen.getByRole("region", { name });
}

function chatTitles(root: HTMLElement): string[] {
  return within(root)
    .queryAllByRole("button")
    .filter(
      (button) =>
        !button.hasAttribute("aria-expanded") && /^(Chat|Pin|Rec)/.test(button.textContent ?? "")
    )
    .map((button) => (button.textContent ?? "").trim());
}

function projectChats(projectId: string, count: number, extra: Partial<ChatHistoryItem> = {}) {
  return Array.from({ length: count }, (_, index) =>
    sidebarChat(`chats/${projectId}-${index}.md`, `Chat ${projectId} ${index + 1}`, index + 1, {
      projectId,
      ...extra,
    })
  );
}

function projects(count: number) {
  return Array.from({ length: count }, (_, index) =>
    sidebarProject(`p${index + 1}`, `Project ${index + 1}`)
  );
}

describe("SessionsSidebarPanel", () => {
  beforeAll(installRadixMenuPolyfills);

  describe("SessionsSidebarPanel()", () => {
    describe("grouping", () => {
      it("shows Pinned, Projects and Recents groups for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({
          items: [
            sidebarChat("chats/pin.md", "Pinned chat", 1, { pinnedAt: 5 }),
            sidebarChat("chats/rec.md", "Recent chat", 2),
            ...projectChats("p1", 1),
          ],
          projects: projects(1),
          expandedProjectIds: new Set(["p1"]),
        });

        expect(within(section("Pinned")).getByText("Pinned chat")).toBeTruthy();
        expect(within(section("Projects")).getByText("Project 1")).toBeTruthy();
        expect(within(section("Projects")).getByText("Chat p1 1")).toBeTruthy();
        expect(within(section("Recents")).getByText("Recent chat")).toBeTruthy();
      });

      it("omits the Pinned and Recents groups that have nothing to show but keeps Projects for its New project button", () => {
        renderPanel({ items: [sidebarChat("chats/rec.md", "Recent chat", 2)] });

        expect(screen.queryByRole("region", { name: "Pinned" })).toBeNull();
        expect(
          within(section("Projects")).getByRole("button", { name: "New project" })
        ).toBeTruthy();
        expect(screen.getByRole("region", { name: "Recents" })).toBeTruthy();
      });

      it("lists a pinned project chat only under Pinned, labelled with its project, for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({
          items: [
            sidebarChat("chats/p1-pin.md", "Pinned project chat", 1, {
              projectId: "p1",
              pinnedAt: 5,
            }),
            ...projectChats("p1", 1),
          ],
          projects: projects(1),
          expandedProjectIds: new Set(["p1"]),
        });

        expect(within(section("Pinned")).getByText("Pinned project chat")).toBeTruthy();
        expect(within(section("Pinned")).getByLabelText("Project: Project 1")).toBeTruthy();
        expect(within(section("Projects")).queryByText("Pinned project chat")).toBeNull();
        expect(screen.getAllByText("Pinned project chat")).toHaveLength(1);
      });

      it("explains that no chats exist yet when there are no chats and no projects", () => {
        renderPanel();

        expect(screen.getByText("No chats yet")).toBeTruthy();
      });

      it("keeps a project without chats visible as a folder", () => {
        renderPanel({ projects: projects(1) });

        expect(screen.getByRole("button", { name: "Project 1" })).toBeTruthy();
        expect(screen.queryByText("No chats yet")).toBeNull();
      });

      it.each([
        ["Pinned", "pinned"],
        ["Projects", "projects"],
        ["Recents", "recents"],
      ])(
        "folds the %s group from its header for https://github.com/Brevilabs/obsidian-copilot-private/issues/802",
        (title, groupId) => {
          const { onToggleGroup } = renderPanel({
            items: [
              sidebarChat("chats/pin.md", "Pinned chat", 1, { pinnedAt: 5 }),
              sidebarChat("chats/rec.md", "Recent chat", 2),
            ],
            projects: projects(1),
          });

          const header = within(section(title)).getByRole("button", { name: title });
          expect(header.getAttribute("aria-expanded")).toBe("true");
          fireEvent.click(header);

          expect(onToggleGroup).toHaveBeenCalledWith(groupId);
        }
      );

      it("hides the rows of a folded group but keeps its header for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({
          items: [
            sidebarChat("chats/pin.md", "Pinned chat", 1, { pinnedAt: 5 }),
            sidebarChat("chats/rec.md", "Recent chat", 2),
          ],
          projects: projects(1),
          collapsedGroups: new Set(["pinned", "projects"]),
        });

        expect(
          within(section("Pinned"))
            .getByRole("button", { name: "Pinned" })
            .getAttribute("aria-expanded")
        ).toBe("false");
        expect(screen.queryByText("Pinned chat")).toBeNull();
        expect(screen.queryByRole("button", { name: "Project 1" })).toBeNull();
        expect(within(section("Recents")).getByText("Recent chat")).toBeTruthy();
      });

      it.each([
        ["keeps the fold chevron hidden after a mouse click focuses a group header", false],
        ["shows the fold chevron when the keyboard focuses a group header", true],
      ])(
        "%s for https://github.com/Brevilabs/obsidian-copilot-private/issues/802",
        (_title, keyboardFocus) => {
          renderPanel({ items: [sidebarChat("chats/rec.md", "Recent chat", 2)] });
          const header = within(section("Recents")).getByRole("button", { name: "Recents" });
          jest.spyOn(header, "matches").mockReturnValue(keyboardFocus);

          act(() => header.focus());

          const chevron = header.querySelector(".lucide-chevron-right")!;
          expect(chevron.classList.contains("tw-visible")).toBe(keyboardFocus);
          expect(chevron.classList.contains("tw-invisible")).toBe(!keyboardFocus);
        }
      );
    });

    describe("projects", () => {
      it("lists the first 5 projects before Show more for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ projects: projects(7) });

        const folders = within(section("Projects"))
          .getAllByRole("button", { name: /^Project \d$/ })
          .map((button) => button.textContent);
        expect(folders).toEqual(["Project 1", "Project 2", "Project 3", "Project 4", "Project 5"]);
      });

      it("reveals every remaining project after Show more", () => {
        renderPanel({ projects: projects(7) });

        fireEvent.click(within(section("Projects")).getByRole("button", { name: "Show more" }));

        expect(within(section("Projects")).getByRole("button", { name: "Project 7" })).toBeTruthy();
        expect(within(section("Projects")).queryByRole("button", { name: "Show more" })).toBeNull();
      });

      it("has no Show more when 5 or fewer projects exist", () => {
        renderPanel({ projects: projects(5) });

        expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
      });

      it("opens a project's home on a click of its row without folding it or opening a chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/840", () => {
        const { onToggleProject, onOpenProject, onOpenChat } = renderPanel({
          projects: projects(1),
          items: projectChats("p1", 2),
        });

        fireEvent.click(screen.getByRole("button", { name: "Project 1" }));

        expect(onOpenProject).toHaveBeenCalledWith("p1");
        expect(onToggleProject).not.toHaveBeenCalled();
        expect(onOpenChat).not.toHaveBeenCalled();
      });

      it("folds or unfolds a project from its chevron without opening the project or a chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/840", () => {
        const { onToggleProject, onOpenProject, onOpenChat } = renderPanel({
          projects: projects(1),
          items: projectChats("p1", 2),
          expandedProjectIds: new Set(["p1"]),
        });

        fireEvent.click(screen.getByRole("button", { name: "Hide chats in Project 1" }));

        expect(onToggleProject).toHaveBeenCalledWith("p1");
        expect(onOpenProject).not.toHaveBeenCalled();
        expect(onOpenChat).not.toHaveBeenCalled();
      });

      it("highlights a collapsed folder whose open chat is hidden inside it for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        const items = projectChats("p1", 1);
        renderPanel({
          projects: projects(1),
          items,
          activeProjectId: "p1",
          activeChatIds: new Set([items[0].id]),
        });

        expect(screen.getByRole("button", { name: "Project 1" }).getAttribute("aria-current")).toBe(
          "true"
        );
      });

      it("starts a chat in the project from the folder's plus for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        const { onOpenProject, onToggleProject } = renderPanel({ projects: projects(2) });

        fireEvent.click(screen.getByRole("button", { name: "New chat in Project 2" }));

        expect(onOpenProject).toHaveBeenCalledWith("p2");
        expect(onToggleProject).not.toHaveBeenCalled();
      });

      it("highlights the folder of the open project landing but not a folder whose own chat is open for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        const items = projectChats("p1", 1);
        const { unmount } = render(
          <AppContext.Provider value={new App()}>
            <SessionsSidebarPanel
              {...baseProps({ projects: projects(2), items, activeProjectId: "p2" })}
            />
          </AppContext.Provider>
        );
        const current = () =>
          screen
            .getAllByRole("button")
            .filter((row) => row.getAttribute("aria-current") === "true")
            .map((row) => row.textContent!.trim());
        expect(current()).toEqual(["Project 2"]);
        unmount();

        renderPanel({
          projects: projects(2),
          items,
          expandedProjectIds: new Set(["p1"]),
          activeProjectId: "p1",
          activeChatIds: new Set([items[0].id]),
        });
        expect(current()).toEqual(["Chat p1 1"]);
      });

      it("brightens only the name of the project holding the current chat, even when that chat is shown inside it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/890", () => {
        const items = projectChats("p1", 1);
        renderPanel({
          projects: projects(2),
          items,
          expandedProjectIds: new Set(["p1"]),
          activeProjectId: "p1",
          activeChatIds: new Set([items[0].id]),
        });

        expect(screen.getByText("Project 1").classList.contains("tw-text-normal")).toBe(true);
        expect(screen.getByText("Project 2").classList.contains("tw-text-muted")).toBe(true);
      });

      it("says an expanded project has no chats instead of leaving an empty gap for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ projects: projects(2), expandedProjectIds: new Set(["p1"]) });

        expect(within(section("Projects")).getAllByText("No chats")).toHaveLength(1);
      });

      it("hides the chats of a collapsed project", () => {
        renderPanel({ projects: projects(1), items: projectChats("p1", 3) });

        expect(screen.queryByText("Chat p1 1")).toBeNull();
      });

      it("lists the 5 newest chats of an expanded project, then Show more for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 8),
          expandedProjectIds: new Set(["p1"]),
        });

        expect(chatTitles(section("Projects"))).toEqual([
          "Chat p1 1",
          "Chat p1 2",
          "Chat p1 3",
          "Chat p1 4",
          "Chat p1 5",
        ]);
        expect(within(section("Projects")).getByRole("button", { name: "Show more" })).toBeTruthy();
      });

      it("reveals the rest of an expanded project's chats after Show more", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 8),
          expandedProjectIds: new Set(["p1"]),
        });

        fireEvent.click(within(section("Projects")).getByRole("button", { name: "Show more" }));

        expect(chatTitles(section("Projects"))).toHaveLength(8);
      });

      it("opens the clicked project chat by its history id", () => {
        const { onOpenChat } = renderPanel({
          projects: projects(1),
          items: projectChats("p1", 2),
          expandedProjectIds: new Set(["p1"]),
        });

        fireEvent.click(screen.getByRole("button", { name: "Chat p1 2" }));

        expect(onOpenChat).toHaveBeenCalledWith("chats/p1-1.md");
      });
    });

    describe("folder status", () => {
      function folderStatus(statusLabel: string): boolean {
        const folder = screen.getByRole("button", { name: /^Project 1/ });
        return within(folder).queryByText(statusLabel) !== null;
      }

      it.each([
        ["waiting", { waitingChatIds: new Set(["chats/p1-2.md"]) }, "Waiting for permission"],
        ["unread", { attentionChatIds: new Set(["chats/p1-2.md"]) }, "Unread result"],
        ["running", { runningChatIds: new Set(["chats/p1-2.md"]) }, "Responding"],
      ])(
        "shows a %s chat of a collapsed project on its folder row for https://github.com/Brevilabs/obsidian-copilot-private/issues/802",
        (_status, sets, label) => {
          renderPanel({ projects: projects(1), items: projectChats("p1", 3), ...sets });

          expect(folderStatus(label)).toBe(true);
        }
      );

      it("shows the most urgent status among the hidden chats (waiting over unread over running)", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 3),
          runningChatIds: new Set(["chats/p1-0.md"]),
          attentionChatIds: new Set(["chats/p1-1.md"]),
          waitingChatIds: new Set(["chats/p1-2.md"]),
        });

        expect(folderStatus("Waiting for permission")).toBe(true);
        expect(folderStatus("Unread result")).toBe(false);
        expect(folderStatus("Responding")).toBe(false);
      });

      it("ignores a stale needs-attention snapshot once the live attention flag clears for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 2, { needsAttention: true }),
        });

        expect(folderStatus("Unread result")).toBe(false);
      });

      it("leaves the folder row clear when every chat is visible and its own row shows the status", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 3),
          expandedProjectIds: new Set(["p1"]),
          waitingChatIds: new Set(["chats/p1-2.md"]),
        });

        expect(folderStatus("Waiting for permission")).toBe(false);
        expect(
          within(screen.getByRole("button", { name: /^Chat p1 3/ })).getByText(
            "Waiting for permission"
          )
        ).toBeTruthy();
      });

      it("shows the status of a chat behind Show more on the folder row until it is revealed for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 8),
          expandedProjectIds: new Set(["p1"]),
          waitingChatIds: new Set(["chats/p1-7.md"]),
        });

        expect(folderStatus("Waiting for permission")).toBe(true);

        fireEvent.click(screen.getByRole("button", { name: "Show more" }));

        expect(folderStatus("Waiting for permission")).toBe(false);
      });

      it("does not count a pinned chat, which stays visible under Pinned, toward its folder for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({
          projects: projects(1),
          items: projectChats("p1", 2, { pinnedAt: 3 }),
          waitingChatIds: new Set(["chats/p1-1.md"]),
        });

        expect(folderStatus("Waiting for permission")).toBe(false);
      });
    });

    describe("Recents", () => {
      const originalObserver = window.IntersectionObserver;
      let callback: IntersectionObserverCallback;
      const observer = {
        disconnect: jest.fn(),
        observe: jest.fn(),
      } as unknown as IntersectionObserver;

      beforeEach(() => {
        window.IntersectionObserver = jest.fn((nextCallback: IntersectionObserverCallback) => {
          callback = nextCallback;
          return observer;
        });
      });
      afterEach(() => {
        window.IntersectionObserver = originalObserver;
      });

      const recents = Array.from({ length: 45 }, (_, index) =>
        sidebarChat(`chats/r-${index}.md`, `Rec ${index + 1}`, index + 1)
      );

      it("loads 20 chats at a time as the list scrolls for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ items: recents });
        expect(chatTitles(section("Recents"))).toHaveLength(20);

        act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], observer));
        expect(chatTitles(section("Recents"))).toHaveLength(40);

        act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], observer));
        expect(chatTitles(section("Recents"))).toHaveLength(45);
      });

      it("lists the newest chat first", () => {
        renderPanel({ items: [...recents].reverse() });

        expect(chatTitles(section("Recents")).slice(0, 2)).toEqual(["Rec 1", "Rec 2"]);
      });
    });

    describe("chat rows", () => {
      const items = [
        sidebarChat("chats/a.md", "Chat A", 3),
        sidebarChat("chats/b.md", "Chat B", 2),
        sidebarChat("chats/c.md", "Chat C", 1),
      ];

      it("highlights only the row of the active chat", () => {
        renderPanel({ items, activeChatIds: new Set(["chats/b.md", "native:opencode:s1"]) });

        const current = screen
          .getAllByRole("button")
          .filter((row) => row.getAttribute("aria-current") === "true");
        expect(current.map((row) => row.textContent!.trim())).toEqual(["Chat B"]);
      });

      it.each([
        ["running", { runningChatIds: new Set(["chats/b.md"]) }, "Responding"],
        ["waiting", { waitingChatIds: new Set(["chats/b.md"]) }, "Waiting for permission"],
        ["unread", { attentionChatIds: new Set(["chats/b.md"]) }, "Unread result"],
      ])("marks a %s chat's row with its status", (_status, sets, label) => {
        renderPanel({ items, ...sets });

        expect(
          within(screen.getByRole("button", { name: /^Chat B/ })).getByText(label)
        ).toBeTruthy();
        expect(screen.getAllByText(label)).toHaveLength(1);
      });

      it("offers Shut down only on chats with a loaded session and closes that session by its history id for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", () => {
        const actions = inertChatActions({
          onCloseSession: jest.fn(async () => {}),
          getChatBookmarkState: () => new Promise<never>(() => {}),
        });
        const { onOpenChat } = renderPanel({
          items,
          actions,
          openChatIds: new Set(["chats/b.md"]),
        });

        expect(screen.getAllByRole("button", { name: "Shut down" })).toHaveLength(1);
        expect(
          within(screen.getByRole("button", { name: /^Chat B/ }).parentElement!).getByRole(
            "button",
            { name: "Shut down" }
          )
        ).toBeTruthy();
        fireEvent.pointerDown(
          within(screen.getByRole("button", { name: /^Chat B/ }).parentElement!).getByRole(
            "button",
            { name: "More actions" }
          ),
          { button: 0, ctrlKey: false }
        );
        fireEvent.click(screen.getByRole("menuitem", { name: "Shut down" }));

        expect(actions.onCloseSession).toHaveBeenCalledWith("chats/b.md");
        expect(onOpenChat).not.toHaveBeenCalled();
      });
    });

    describe("activity", () => {
      const ACTIVITY = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1062";
      const TITLES = ["Alpha notes", "Bravo plan", "Charlie draft", "Delta review"];
      const items = [
        sidebarChat("chats/alpha.md", "Alpha notes", 50, { lastReplyAt: 3_000, unread: true }),
        sidebarChat("chats/bravo.md", "Bravo plan", 40, {
          lastReplyAt: 1_000,
          pinnedAt: 4,
          projectId: "p1",
        }),
        sidebarChat("chats/charlie.md", "Charlie draft", 30, {
          lastReplyAt: 2_000,
          unread: true,
          reply: { kind: "waiting", text: "Bash: echo hi", images: [] },
        }),
        sidebarChat("chats/delta.md", "Delta review", 20, { lastReplyAt: 4_000 }),
      ];
      const bell = () => screen.getByRole("button", { name: /activity/ });
      const cards = () =>
        screen
          .getAllByRole("button")
          .filter((button) => button.parentElement?.hasAttribute("data-recent-chat-card"));
      const cardTitles = () =>
        cards().map((card) => TITLES.find((title) => card.textContent!.includes(title)));
      const card = (title: string) => cards().find((each) => each.textContent!.includes(title))!;
      const cardActions = (title: string) => within(card(title).parentElement!);

      it(`starts with the bell off and the groups shown, and counts the unread chats beside it for ${ACTIVITY}`, () => {
        renderPanel({ items, projects: projects(1) });

        expect(bell().getAttribute("aria-pressed")).toBe("false");
        expect(bell().textContent).toBe("2");
        expect(bell().getAttribute("aria-label")).toBe("Show activity, 2 unread");
        expect(section("Pinned")).toBeTruthy();
        expect(cards()).toEqual([]);
      });

      it(`shows no count beside the bell when no chat is unread for ${ACTIVITY}`, () => {
        renderPanel({ items: items.map((item) => ({ ...item, unread: undefined })) });

        expect(bell().textContent).toBe("");
        expect(bell().getAttribute("aria-label")).toBe("Show activity");
      });

      it(`replaces Pinned, Projects and Recents with every chat as a card, newest reply first, and keeps the count while pressed for ${ACTIVITY}`, () => {
        renderPanel({ items, projects: projects(1) });

        fireEvent.click(bell());

        expect(bell().getAttribute("aria-pressed")).toBe("true");
        expect(bell().getAttribute("aria-label")).toBe("Hide activity, 2 unread");
        expect(screen.queryByRole("region")).toBeNull();
        expect(cardTitles()).toEqual([
          "Delta review",
          "Alpha notes",
          "Charlie draft",
          "Bravo plan",
        ]);
        expect(within(card("Bravo plan")).getByText("Project 1")).toBeTruthy();
      });

      it(`asks to toggle Activity from the bell, and restores the groups when it is pressed again, for ${ACTIVITY}`, () => {
        const { onToggleActivity } = renderPanel({ items, projects: projects(1) });

        fireEvent.click(bell());
        fireEvent.click(bell());

        expect(onToggleActivity).toHaveBeenCalledTimes(2);
        expect(section("Recents")).toBeTruthy();
        expect(cards()).toEqual([]);
      });

      it(`marks only unread cards as unread, highlights the open chat's card, and opens a card's chat by its history id for ${ACTIVITY}`, () => {
        const { onOpenChat } = renderPanel({ items, activeChatIds: new Set(["chats/delta.md"]) });
        fireEvent.click(bell());

        expect(cards().map((each) => !!within(each).queryByText("Unread result"))).toEqual([
          false,
          true,
          true,
          false,
        ]);
        expect(card("Delta review").getAttribute("aria-current")).toBe("true");
        fireEvent.click(card("Alpha notes"));
        expect(onOpenChat).toHaveBeenCalledWith("chats/alpha.md");
      });

      it("opens a file the chat changed from its card without opening the chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/1064", () => {
        const changed = items.map((item) =>
          item.id === "chats/alpha.md"
            ? { ...item, changedFiles: [{ path: "Notes/Alpha.md", status: "modified" as const }] }
            : item
        );
        const { onOpenChat, onOpenFile } = renderPanel({ items: changed });
        fireEvent.click(bell());

        fireEvent.click(screen.getByRole("button", { name: "Notes/Alpha.md" }));

        expect(onOpenFile).toHaveBeenCalledWith("Notes/Alpha.md");
        expect(onOpenChat).not.toHaveBeenCalled();
      });

      it("shows each card's status with the same icon as its chat's row, and the time on a read idle card, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1122", () => {
        renderPanel({
          items,
          waitingChatIds: new Set(["chats/charlie.md"]),
          runningChatIds: new Set(["chats/delta.md"]),
        });
        fireEvent.click(bell());

        expect(within(card("Alpha notes")).getByText("Unread result")).toBeTruthy();
        expect(within(card("Charlie draft")).getByText("Waiting for permission")).toBeTruthy();
        expect(within(card("Delta review")).getByText("Responding")).toBeTruthy();
        expect(
          within(card("Bravo plan")).queryByText(/Unread result|Waiting|Responding/)
        ).toBeNull();
      });

      it(`offers Mark as read only on an unread card that is not waiting on the user, and Archive on every card, for ${ACTIVITY}`, () => {
        const actions = inertChatActions({ onSetChatArchived: jest.fn(async () => {}) });
        const { onMarkRead, onOpenChat } = renderPanel({
          items,
          actions,
          waitingChatIds: new Set(["chats/charlie.md"]),
        });
        fireEvent.click(bell());

        expect(
          cardActions("Delta review").queryByRole("button", { name: "Mark as read" })
        ).toBeNull();
        expect(
          cardActions("Charlie draft").queryByRole("button", { name: "Mark as read" })
        ).toBeNull();
        fireEvent.click(cardActions("Alpha notes").getByRole("button", { name: "Mark as read" }));
        fireEvent.click(cardActions("Bravo plan").getByRole("button", { name: "Archive chat" }));

        expect(onMarkRead).toHaveBeenCalledWith("chats/alpha.md");
        expect(actions.onSetChatArchived).toHaveBeenCalledWith("chats/bravo.md", true);
        expect(onOpenChat).not.toHaveBeenCalled();
      });

      it(`lists only unread chats and the open chat under Unread, and every chat again under All, in the Filter activity switch, for ${ACTIVITY}`, () => {
        const { onActivityFilterChange } = renderPanel({
          items,
          activeChatIds: new Set(["chats/bravo.md"]),
        });
        fireEvent.click(bell());

        expect(screen.getByRole("radiogroup", { name: "Filter activity" })).toBeTruthy();
        fireEvent.click(screen.getByRole("radio", { name: "Unread" }));
        expect(onActivityFilterChange).toHaveBeenCalledWith("unread");
        expect(cardTitles()).toEqual(["Alpha notes", "Charlie draft", "Bravo plan"]);

        fireEvent.click(screen.getByRole("radio", { name: "All" }));
        expect(cardTitles()).toEqual([
          "Delta review",
          "Alpha notes",
          "Charlie draft",
          "Bravo plan",
        ]);
      });

      it(`moves focus to the All / Unread switch when the last focused card leaves Unread, so a keyboard user keeps their place, for ${ACTIVITY}`, () => {
        const panel = (listed: ChatHistoryItem[]) => (
          <AppContext.Provider value={new App()}>
            <PanelWithActivityState {...baseProps({ items: listed })} />
          </AppContext.Provider>
        );
        const { rerender } = render(panel([items[0], items[3]]));
        fireEvent.click(bell());
        fireEvent.click(screen.getByRole("radio", { name: "Unread" }));
        cardActions("Alpha notes").getByRole("button", { name: "Mark as read" }).focus();

        rerender(panel([{ ...items[0], unread: undefined }, items[3]]));

        expect(screen.getByText("No unread chats")).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Unread" }));
      });

      it(`says so when there is nothing to list under All or Unread for ${ACTIVITY}`, () => {
        renderPanel({ items: [] });
        fireEvent.click(bell());
        expect(screen.getByText("No chats yet")).toBeTruthy();

        cleanup();
        renderPanel({ items: [items[3]] });
        fireEvent.click(bell());
        fireEvent.click(screen.getByRole("radio", { name: "Unread" }));

        expect(screen.getByText("No unread chats")).toBeTruthy();
      });

      it(`lists matching chats as rows while searching, and hides the All / Unread switch, for ${ACTIVITY}`, () => {
        renderPanel({ items });
        fireEvent.click(bell());
        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
          target: { value: "Bravo" },
        });

        expect(cards()).toEqual([]);
        expect(screen.getByRole("button", { name: /^Bravo plan/ })).toBeTruthy();
        expect(screen.queryByRole("radiogroup")).toBeNull();
      });
    });

    describe("new project", () => {
      const plusButton = () =>
        within(section("Projects")).getByRole("button", { name: "New project" });
      const startProject = () => fireEvent.click(plusButton());
      const dialog = () => screen.queryByRole("dialog", { name: "New project" });
      const nameField = () => screen.getByPlaceholderText("Project name");
      const typeName = (name: string) => fireEvent.change(nameField(), { target: { value: name } });

      afterEach(() => jest.restoreAllMocks());

      it("opens the project dialog from the Projects plus even when no project exists yet for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        renderPanel();

        expect(dialog()).toBeNull();

        startProject();

        expect(dialog()).toBeTruthy();
        expect(nameField()).toBeTruthy();
      });

      it("anchors the dialog to the plus that opened it for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        renderPanel();
        jest.spyOn(plusButton(), "getBoundingClientRect").mockReturnValue({
          top: 100,
          bottom: 120,
          left: 300,
          right: 320,
          width: 20,
          height: 20,
          x: 300,
          y: 100,
          toJSON: () => ({}),
        });

        startProject();

        expect(dialog()!.style.left).toBe("180px");
      });

      it("keeps the plus visible while its dialog is open and hides it again after closing for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        renderPanel();
        const wrapper = plusButton().parentElement!;

        expect(wrapper.classList.contains("tw-visible")).toBe(false);

        startProject();

        expect(wrapper.classList.contains("tw-visible")).toBe(true);

        fireEvent.click(within(dialog()!).getByRole("button", { name: "Cancel" }));

        expect(wrapper.classList.contains("tw-visible")).toBe(false);
      });

      it("creates the project with the trimmed name on Enter and closes the dialog for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
        const { onCreateProject } = renderPanel();
        startProject();
        typeName("  Garden plans ");

        await act(async () => {
          fireEvent.keyDown(nameField(), { key: "Enter" });
        });

        expect(onCreateProject).toHaveBeenCalledWith("Garden plans");
        expect(dialog()).toBeNull();
      });

      it("creates nothing and closes the dialog on Cancel for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        const { onCreateProject } = renderPanel();
        startProject();
        typeName("Garden plans");

        fireEvent.click(within(dialog()!).getByRole("button", { name: "Cancel" }));

        expect(onCreateProject).not.toHaveBeenCalled();
        expect(dialog()).toBeNull();
      });

      it("creates nothing and closes the dialog on Escape for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", () => {
        const { onCreateProject } = renderPanel();
        startProject();
        typeName("Garden plans");

        fireEvent.keyDown(window, { key: "Escape" });

        expect(onCreateProject).not.toHaveBeenCalled();
        expect(dialog()).toBeNull();
      });

      it("keeps the dialog open and reports the creation error when the project cannot be created for https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
        const onCreateProject = jest
          .fn()
          .mockRejectedValue(new Error('A project with the name "Garden" already exists'));
        renderPanel({ onCreateProject });
        startProject();
        typeName("Garden");

        await act(async () => {
          fireEvent.keyDown(nameField(), { key: "Enter" });
        });

        expect(Notice).toHaveBeenCalledWith('A project with the name "Garden" already exists');
        expect(dialog()).toBeTruthy();
        expect((nameField() as HTMLInputElement).value).toBe("Garden");
      });

      it("hides the plus while the title filter is active", () => {
        renderPanel({ items: [sidebarChat("chats/a.md", "Chat A", 1)] });

        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
          target: { value: "Chat" },
        });

        expect(screen.queryByRole("button", { name: "New project" })).toBeNull();
      });
    });

    describe("header", () => {
      it("right-aligns New chat, then the activity bell, search, options and Close Copilot Navigator on one row, with no Copilot title, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103 and https://github.com/Brevilabs/obsidian-copilot-private/issues/1062", () => {
        renderPanel();

        const headerRow = screen.getByRole("button", { name: "New chat" }).parentElement!;
        const spacer = headerRow.firstElementChild!;
        expect(spacer.textContent).toBe("");
        expect(spacer.classList.contains("tw-flex-1")).toBe(true);
        expect(
          within(headerRow)
            .getAllByRole("button")
            .map((button) => button.getAttribute("aria-label") ?? button.textContent)
        ).toEqual([
          "New chat",
          "Show activity",
          "Search chats",
          "Sidebar options",
          "Close Copilot Navigator",
        ]);
        expect(screen.queryByRole("heading", { name: "Copilot" })).toBeNull();
      });

      it("asks to close the Navigator from its close button for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
        const { onClose } = renderPanel();

        fireEvent.click(screen.getByRole("button", { name: "Close Copilot Navigator" }));

        expect(onClose).toHaveBeenCalledTimes(1);
      });

      it("shows New chat as a primary button named by its own label, with no hover tooltip, for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel();

        const newChat = screen.getByRole("button", { name: "New chat" });
        expect(newChat.classList.contains("mod-cta")).toBe(true);
        expect(newChat.hasAttribute("aria-label")).toBe(false);
        expect(newChat.hasAttribute("title")).toBe(false);
      });

      it("starts a new chat from the New chat button", () => {
        const { onNewChat } = renderPanel();

        fireEvent.click(screen.getByRole("button", { name: "New chat" }));

        expect(onNewChat).toHaveBeenCalledTimes(1);
      });

      it("opens the Archived view from the header menu for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        const { onViewArchived } = renderPanel();

        fireEvent.pointerDown(screen.getByRole("button", { name: "Sidebar options" }), {
          button: 0,
          ctrlKey: false,
        });
        fireEvent.click(screen.getByRole("menuitem", { name: "View archived" }));

        expect(onViewArchived).toHaveBeenCalledTimes(1);
      });
    });

    describe("title filter", () => {
      const items = [
        sidebarChat("chats/pin.md", "Pin launch plan", 1, { pinnedAt: 5, projectId: "p1" }),
        sidebarChat("chats/rec.md", "Rec launch notes", 2),
        sidebarChat("chats/other.md", "Rec unrelated", 3),
        ...projectChats("p1", 2),
        sidebarChat("chats/p1-launch.md", "Chat p1 launch", 9, { projectId: "p1" }),
      ];

      function search(text: string) {
        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
          target: { value: text },
        });
      }

      it("hides the search field until the header search icon is used", () => {
        renderPanel({ items });

        expect(screen.queryByPlaceholderText("Search chats...")).toBeNull();
      });

      it("puts the cursor in the search field as soon as the header search icon opens it for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ items });

        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));

        expect(document.activeElement).toBe(screen.getByPlaceholderText("Search chats..."));
      });

      it("closes search on Escape, restores every group and returns focus to the search button for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ items });
        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
          target: { value: "zzz" },
        });

        fireEvent.keyDown(screen.getByPlaceholderText("Search chats..."), { key: "Escape" });

        expect(screen.queryByPlaceholderText("Search chats...")).toBeNull();
        expect(screen.queryByText("No matching chats")).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole("button", { name: "Search chats" }));
      });

      it("lists matching chats from every group in one list, even from a collapsed project, for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ items, projects: projects(1) });

        search("launch");

        expect(screen.queryByRole("region")).toBeNull();
        expect(
          screen
            .getAllByRole("button", { name: /launch/ })
            .map((button) => (button.textContent ?? "").trim())
        ).toEqual(["Pin launch planProject 1", "Rec launch notes", "Chat p1 launchProject 1"]);
      });

      it("says no chats match when nothing matches for https://github.com/Brevilabs/obsidian-copilot-private/issues/802", () => {
        renderPanel({ items, projects: projects(1) });

        search("zebra");

        expect(screen.getByText("No matching chats")).toBeTruthy();
        expect(screen.queryByRole("region")).toBeNull();
      });

      describe("with many matches", () => {
        const originalObserver = window.IntersectionObserver;
        let callback: IntersectionObserverCallback;
        const observer = {
          disconnect: jest.fn(),
          observe: jest.fn(),
        } as unknown as IntersectionObserver;

        beforeEach(() => {
          window.IntersectionObserver = jest.fn((nextCallback: IntersectionObserverCallback) => {
            callback = nextCallback;
            return observer;
          });
        });
        afterEach(() => {
          window.IntersectionObserver = originalObserver;
        });

        const manyMatches = Array.from({ length: 45 }, (_, index) =>
          sidebarChat(`chats/m-${index}.md`, `Rec match ${index + 1}`, index + 1)
        );
        const matchCount = () => screen.getAllByRole("button", { name: /^Rec match/ }).length;

        it("lists 20 matches at a time as the list scrolls for https://github.com/Brevilabs/obsidian-copilot-private/issues/808", () => {
          renderPanel({ items: manyMatches });
          search("match");
          expect(matchCount()).toBe(20);

          act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], observer));
          expect(matchCount()).toBe(40);

          act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], observer));
          expect(matchCount()).toBe(45);
        });

        it("starts again at 20 matches when the filter text changes for https://github.com/Brevilabs/obsidian-copilot-private/issues/808", () => {
          renderPanel({ items: manyMatches });
          search("match");
          act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], observer));
          expect(matchCount()).toBe(40);

          fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
            target: { value: "Rec match" },
          });

          expect(matchCount()).toBe(20);
        });
      });

      it("restores the grouped view when the filter is cleared", () => {
        renderPanel({ items, projects: projects(1) });
        search("launch");

        fireEvent.click(screen.getByRole("button", { name: "Clear search" }));

        expect(screen.getByRole("region", { name: "Pinned" })).toBeTruthy();
        expect(screen.getByRole("region", { name: "Recents" })).toBeTruthy();
      });

      it("restores the grouped view when the search is closed with the header icon", () => {
        renderPanel({ items, projects: projects(1) });
        search("launch");

        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));

        expect(screen.queryByPlaceholderText("Search chats...")).toBeNull();
        expect(screen.getByRole("region", { name: "Projects" })).toBeTruthy();
      });
    });

    describe("drag reorder", () => {
      const pins = [
        sidebarChat("chats/pin-a.md", "Pin A", 1, { pinnedAt: 300 }),
        sidebarChat("chats/pin-b.md", "Pin B", 1, { pinnedAt: 200 }),
        sidebarChat("chats/pin-c.md", "Pin C", 1, { pinnedAt: 100 }),
      ];
      let layout: jest.SpyInstance;

      beforeEach(() => {
        jest.useFakeTimers();
        layout = stackRowsVertically();
      });
      afterEach(() => {
        jest.useRealTimers();
        layout.mockRestore();
      });

      it("re-pins a pinned chat dropped by keyboard at a time between its new neighbours for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", () => {
        const onSetChatPinned = jest.fn().mockResolvedValue(undefined);
        renderPanel({ items: pins, actions: inertChatActions({ onSetChatPinned }) });

        dragByKeyboard(screen.getByRole("button", { name: "Pin A" }), "ArrowDown", 1);

        expect(onSetChatPinned).toHaveBeenCalledWith("chats/pin-a.md", true, 150);
      });

      it("announces a keyboard move by the chat's title and position, never its note path, for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", () => {
        renderPanel({ items: pins });

        dragByKeyboard(screen.getByRole("button", { name: "Pin A" }), "ArrowDown", 1);

        const announcement = document.querySelector("[aria-live]")?.textContent ?? "";
        expect(announcement).toContain("Pin A was dropped at position 2 of");
        expect(announcement).not.toContain(".md");
      });

      it("stores the new project order when a project is dropped by keyboard for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", () => {
        const props = renderPanel({ projects: projects(3) });
        const first = within(section("Projects")).getByRole("button", { name: "Project 1" });

        dragByKeyboard(first, "ArrowDown", 2);

        expect(props.onReorderProjects).toHaveBeenCalledWith(["p2", "p3", "p1"]);
      });

      it("keeps Enter for opening a pinned chat or a project's home instead of picking the row up for https://github.com/Brevilabs/obsidian-copilot-private/issues/811 and https://github.com/Brevilabs/obsidian-copilot-private/issues/840", () => {
        const props = renderPanel({ items: pins, projects: projects(1) });
        const pin = screen.getByRole("button", { name: "Pin A" });
        const folder = screen.getByRole("button", { name: "Project 1" });

        fireEvent.keyDown(pin, { code: "Enter" });
        fireEvent.keyDown(folder, { code: "Enter" });
        expect(pin.getAttribute("aria-pressed")).toBeNull();
        expect(folder.getAttribute("aria-pressed")).toBeNull();
        fireEvent.click(pin);
        fireEvent.click(folder);

        expect(props.onOpenChat).toHaveBeenCalledWith("chats/pin-a.md");
        expect(props.onOpenProject).toHaveBeenCalledWith("p1");
      });

      it("offers reordering on Pinned and project rows only, not on Recents, project chats or search results, for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", () => {
        renderPanel({
          items: [...pins, sidebarChat("chats/rec.md", "Rec A", 1), ...projectChats("p1", 1)],
          projects: projects(1),
          expandedProjectIds: new Set(["p1"]),
        });
        const sortable = () =>
          screen
            .queryAllByRole("button")
            .filter((button) => button.getAttribute("aria-roledescription") === "sortable")
            .map((button) => button.textContent);

        expect(sortable()).toEqual(["Pin A", "Pin B", "Pin C", "Project 1"]);

        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
          target: { value: "A" },
        });
        expect(sortable()).toEqual([]);
      });

      it("ignores a keyboard drag attempt on a Recents row for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", () => {
        const onSetChatPinned = jest.fn().mockResolvedValue(undefined);
        const props = renderPanel({
          items: [
            ...pins,
            sidebarChat("chats/rec-1.md", "Rec 1", 1),
            sidebarChat("chats/rec-2.md", "Rec 2", 2),
          ],
          projects: projects(2),
          actions: inertChatActions({ onSetChatPinned }),
        });

        dragByKeyboard(screen.getByRole("button", { name: "Rec 1" }), "ArrowDown", 1);

        expect(chatTitles(section("Recents"))).toEqual(["Rec 1", "Rec 2"]);
        expect(onSetChatPinned).not.toHaveBeenCalled();
        expect(props.onReorderProjects).not.toHaveBeenCalled();
      });
    });

    describe("selecting several chats", () => {
      const ISSUE = "https://github.com/logancyang/obsidian-copilot/issues/3553";
      const mixedItems = () => [
        sidebarChat("chats/pin.md", "Pinned chat", 1, { pinnedAt: 5 }),
        ...projectChats("p1", 2),
        sidebarChat("chats/rec-1.md", "Recent chat 1", 3),
        sidebarChat("chats/rec-2.md", "Recent chat 2", 4),
      ];
      const row = (title: string) => screen.getByRole("button", { name: title });
      const menuItems = () =>
        within(screen.getByRole("menu"))
          .getAllByRole("menuitem")
          .map((item) => item.textContent);

      beforeEach(() => mockConfirms.splice(0));

      it(`${ISSUE} selects every shown chat between a Pinned chat and a Recents chat, project chats included, without opening any`, () => {
        const onDeleteChats = jest.fn(async () => {});
        const props = renderPanel({
          items: mixedItems(),
          projects: projects(1),
          expandedProjectIds: new Set(["p1"]),
          actions: inertChatActions({ onDeleteChats }),
        });

        fireEvent.click(row("Pinned chat"), { metaKey: true });
        fireEvent.click(row("Recent chat 1"), { shiftKey: true });
        fireEvent.contextMenu(row("Chat p1 2"));
        act(() => {
          fireEvent.click(
            within(screen.getByRole("menu")).getByRole("menuitem", { name: "Delete 4 chats" })
          );
        });
        expect(mockConfirms.at(-1)?.title).toBe("Delete 4 chats");
        void mockConfirms.at(-1)?.onConfirm();

        expect(props.onOpenChat).not.toHaveBeenCalled();
        expect(onDeleteChats).toHaveBeenCalledWith([
          "chats/pin.md",
          "chats/p1-0.md",
          "chats/p1-1.md",
          "chats/rec-1.md",
        ]);
      });

      it(`${ISSUE} skips the chats of a folded group in a Shift-click range`, () => {
        const onArchiveChats = jest.fn(async () => {});
        renderPanel({
          items: mixedItems(),
          projects: projects(1),
          expandedProjectIds: new Set(["p1"]),
          collapsedGroups: new Set(["projects"]),
          actions: inertChatActions({ onArchiveChats }),
        });

        fireEvent.click(row("Pinned chat"), { metaKey: true });
        fireEvent.click(row("Recent chat 2"), { shiftKey: true });
        fireEvent.contextMenu(row("Recent chat 2"));
        expect(menuItems()).toEqual(["Archive 3 chats", "Delete 3 chats"]);
        act(() => {
          fireEvent.click(
            within(screen.getByRole("menu")).getByRole("menuitem", { name: "Archive 3 chats" })
          );
        });
        void mockConfirms.at(-1)?.onConfirm();

        expect(onArchiveChats).toHaveBeenCalledWith([
          "chats/pin.md",
          "chats/rec-1.md",
          "chats/rec-2.md",
        ]);
      });

      it(`${ISSUE} opens a plain-clicked chat and drops the selection`, () => {
        const props = renderPanel({ items: mixedItems() });

        fireEvent.click(row("Recent chat 1"), { metaKey: true });
        fireEvent.click(row("Recent chat 2"), { metaKey: true });
        fireEvent.click(row("Pinned chat"));
        fireEvent.contextMenu(row("Recent chat 1"));

        expect(props.onOpenChat).toHaveBeenCalledWith("chats/pin.md");
        expect(menuItems()).toContain("Rename");
      });

      it(`${ISSUE} drops the selection when the search text changes`, () => {
        renderPanel({ items: mixedItems() });

        fireEvent.click(row("Recent chat 1"), { metaKey: true });
        fireEvent.click(row("Recent chat 2"), { metaKey: true });
        fireEvent.click(screen.getByRole("button", { name: "Search chats" }));
        fireEvent.change(screen.getByPlaceholderText("Search chats..."), {
          target: { value: "Recent" },
        });
        fireEvent.contextMenu(row("Recent chat 1"));

        expect(menuItems()).toContain("Rename");
      });
    });
  });
});
