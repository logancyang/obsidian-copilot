import { CopilotChatTabs, type CopilotChatTabItem } from "@/agentMode/ui/home/CopilotChatTabs";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

const ISSUE_1162 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1162";

const MAYA = { name: "Maya", title: "Research partner", faceSrc: "face:maya" };

function tab(key: string, title: string, extra: Partial<CopilotChatTabItem> = {}) {
  return { key, title, status: "idle", active: false, backendId: "claude", ...extra } as const;
}

const PRICING = tab("pricing", "Pricing page copy", { active: true });
const SOURCES = tab("sources", "Sources for the pricing study", { status: "running" });

function renderTabs(tabs: readonly CopilotChatTabItem[], onNewChat?: () => void) {
  const handlers = { onSelect: jest.fn(), onClose: jest.fn(), onRename: jest.fn() };
  const view = render(
    <TooltipProvider>
      <CopilotChatTabs tabs={tabs} {...handlers} onNewChat={onNewChat} />
    </TooltipProvider>
  );
  return { ...view, ...handlers };
}

function stripWidth(px: number) {
  jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(px);
}

function openMenu(button: HTMLElement) {
  fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
}

function hasDot(element: HTMLElement): boolean {
  return element.querySelector("[data-attention-dot]") !== null;
}

describe("CopilotChatTabs", () => {
  beforeAll(() => installRadixMenuPolyfills());
  beforeEach(() => {
    stripWidth(1000);
    (window as { ResizeObserver?: unknown }).ResizeObserver = jest.fn(() => ({
      observe: jest.fn(),
      disconnect: jest.fn(),
    }));
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
  });

  describe("CopilotChatTabs()", () => {
    it(`shows one tab per chat, in order, with the open chat's tab selected and a spinner on a responding chat (${ISSUE_1162})`, () => {
      renderTabs([PRICING, SOURCES]);

      const tabs = screen.getAllByRole("tab");
      expect(tabs.map((t) => t.textContent)).toEqual([
        "Pricing page copy",
        "Sources for the pricing study",
      ]);
      expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false"]);
      expect(tabs.map((t) => t.querySelector(".tw-animate-spin") !== null)).toEqual([false, true]);
    });

    it(`renders nothing when there are no tabs and no New chat button, so the home has no empty bar (${ISSUE_1162})`, () => {
      const { container } = renderTabs([]);

      expect(container.firstChild).toBeNull();
    });

    it(`reports the chosen tab, and closes a tab from its Close tab button, a middle click or right-click → Close (${ISSUE_1162})`, () => {
      const { onSelect, onClose } = renderTabs([PRICING, SOURCES]);
      const sources = screen.getByRole("tab", { name: /Sources/ });
      const pricing = screen.getByRole("tab", { name: /Pricing/ });

      fireEvent.click(sources);
      fireEvent.click(within(sources).getByRole("button", { name: "Close tab" }));
      fireEvent(pricing, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
      fireEvent(pricing, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
      fireEvent.contextMenu(sources);
      fireEvent.click(screen.getByRole("menuitem", { name: "Close" }));

      expect(onSelect.mock.calls).toEqual([["sources"]]);
      expect(onClose.mock.calls).toEqual([["sources"], ["pricing"], ["sources"]]);
    });

    it(`renames a tab from right-click → Rename with the trimmed name, and keeps the old name when the new one is blank or Escape is pressed (${ISSUE_1162})`, () => {
      const { onRename } = renderTabs([PRICING, SOURCES]);
      const rename = (name: RegExp) => {
        fireEvent.contextMenu(screen.getByRole("tab", { name }));
        fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
        return screen.getByRole<HTMLInputElement>("textbox");
      };

      const input = rename(/Pricing/);
      expect(input.value).toBe("Pricing page copy");
      fireEvent.change(input, { target: { value: "  Annual plan pricing  " } });
      fireEvent.keyDown(input, { key: "Enter" });

      const blank = rename(/Sources/);
      fireEvent.change(blank, { target: { value: "   " } });
      fireEvent.keyDown(blank, { key: "Enter" });

      const escaped = rename(/Sources/);
      fireEvent.change(escaped, { target: { value: "Never saved" } });
      fireEvent.keyDown(escaped, { key: "Escape" });
      fireEvent.blur(escaped);

      expect(onRename.mock.calls).toEqual([["pricing", "Annual plan pricing"]]);
      expect(screen.getAllByRole("tab")).toHaveLength(2);
    });

    it(`keeps the open chat's tab in the last visible slot and lists the tabs that do not fit under Show N more chats (${ISSUE_1162})`, () => {
      stripWidth(400);
      const { onSelect, onClose } = renderTabs([
        tab("first", "First"),
        tab("second", "Second"),
        tab("third", "Third"),
        tab("fourth", "Fourth", { active: true }),
      ]);

      expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["First", "Fourth"]);
      openMenu(screen.getByRole("button", { name: "Show 2 more chats" }));
      const rows = screen.getAllByRole("menuitem");
      expect(rows.map((row) => row.textContent)).toEqual(["Second", "Third"]);

      fireEvent.click(within(rows[1]).getByRole("button", { name: "Close tab" }));
      fireEvent.click(rows[0]);

      expect(onClose.mock.calls).toEqual([["third"]]);
      expect(onSelect.mock.calls).toEqual([["second"]]);
    });

    it(`puts the blue dot on a chat that waits on the user or finished unseen, and on Show N more chats while such a chat sits in it (${ISSUE_1162})`, () => {
      stripWidth(400);
      renderTabs([
        tab("waits", "Waits on you", { status: "waiting" }),
        tab("quiet", "Quiet chat"),
        tab("done", "Finished unseen", { status: "unread" }),
        tab("open", "Open chat", { active: true }),
      ]);

      expect(hasDot(screen.getByRole("tab", { name: /Waits on you/ }))).toBe(true);
      expect(hasDot(screen.getByRole("tab", { name: /Open chat/ }))).toBe(false);
      expect(hasDot(screen.getByRole("button", { name: "Show 2 more chats" }))).toBe(true);
    });

    it(`shows a New chat button right after the tabs only when it is given one, and keeps it in a strip with no tabs (${ISSUE_1162})`, () => {
      const { rerender } = renderTabs([PRICING, SOURCES]);
      expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();

      const onNewChat = jest.fn();
      rerender(
        <TooltipProvider>
          <CopilotChatTabs
            tabs={[PRICING, SOURCES]}
            onSelect={jest.fn()}
            onClose={jest.fn()}
            onRename={jest.fn()}
            onNewChat={onNewChat}
          />
        </TooltipProvider>
      );
      const newChat = screen.getByRole("button", { name: "New chat" });
      expect(screen.getByRole("tablist").nextElementSibling).toBe(newChat);
      fireEvent.click(newChat);
      expect(onNewChat).toHaveBeenCalledTimes(1);

      rerender(
        <TooltipProvider>
          <CopilotChatTabs
            tabs={[]}
            onSelect={jest.fn()}
            onClose={jest.fn()}
            onRename={jest.fn()}
            onNewChat={onNewChat}
          />
        </TooltipProvider>
      );
      expect(screen.queryAllByRole("tab")).toHaveLength(0);
      expect(screen.getByRole("button", { name: "New chat" })).toBeTruthy();
    });

    it(`says who a teammate chat's tab is with when the tab is focused, and shows no card on a Copilot chat's tab (${ISSUE_1162})`, () => {
      renderTabs([tab("launch", "Launch video plan", { teammate: MAYA }), PRICING]);

      fireEvent.focus(screen.getByRole("tab", { name: /Launch video plan/ }));
      expect(screen.getAllByText("Working with you in Launch video plan").length).toBeGreaterThan(
        0
      );
      expect(screen.getAllByText("Research partner").length).toBeGreaterThan(0);

      fireEvent.blur(screen.getByRole("tab", { name: /Launch video plan/ }));
      fireEvent.focus(screen.getByRole("tab", { name: /Pricing/ }));
      expect(screen.queryByText(/Working with you in/)).toBeNull();
    });
  });
});
