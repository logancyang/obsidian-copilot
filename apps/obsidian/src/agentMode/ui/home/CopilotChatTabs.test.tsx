import { CopilotChatTabs, type CopilotChatTabItem } from "@/agentMode/ui/home/CopilotChatTabs";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";

const ISSUE_1162 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1162";

const PRICING: CopilotChatTabItem = {
  key: "chats/pricing.md",
  title: "Pricing page copy",
  status: "idle",
  active: true,
  backendId: "claude",
};
const SOURCES: CopilotChatTabItem = {
  key: "chats/sources.md",
  title: "Sources for the pricing study",
  status: "running",
  active: false,
  backendId: "claude",
};

function renderTabs(tabs: readonly CopilotChatTabItem[], onNewChat?: () => void) {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const view = render(
    <CopilotChatTabs tabs={tabs} onSelect={onSelect} onClose={onClose} onNewChat={onNewChat} />
  );
  return { ...view, onSelect, onClose };
}

describe("CopilotChatTabs", () => {
  beforeAll(() => installRadixMenuPolyfills());

  describe("CopilotChatTabs()", () => {
    it(`shows one tab per chat, in order, with the open chat's tab selected and a responding chat's spinning icon (${ISSUE_1162})`, () => {
      renderTabs([PRICING, SOURCES]);

      const tabs = screen.getAllByRole("tab");
      expect(tabs.map((tab) => tab.textContent)).toEqual([
        "Pricing page copy",
        "RespondingSources for the pricing study",
      ]);
      expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    });

    it(`renders nothing when there are no tabs, so the pane has no empty bar (${ISSUE_1162})`, () => {
      const { container } = renderTabs([]);

      expect(container.firstChild).toBeNull();
    });

    it(`reports the chosen tab, and closes a tab from its Close tab button or a middle click without choosing it (${ISSUE_1162})`, () => {
      const { onSelect, onClose } = renderTabs([PRICING, SOURCES]);
      const sources = screen.getByRole("tab", { name: /Sources for the pricing study/ });

      fireEvent.click(sources);
      fireEvent.click(within(sources.parentElement!).getByRole("button", { name: "Close tab" }));
      fireEvent(
        screen.getByRole("tab", { name: "Pricing page copy" }).parentElement!,
        new MouseEvent("auxclick", { bubbles: true, button: 1 })
      );

      expect(onSelect.mock.calls).toEqual([["chats/sources.md"]]);
      expect(onClose.mock.calls).toEqual([["chats/sources.md"], ["chats/pricing.md"]]);
    });

    it(`shows a New chat button after the tabs only when it is given one, as in a chat where the strip replaces the header (${ISSUE_1162})`, () => {
      const { rerender } = renderTabs([PRICING, SOURCES]);
      expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();

      const onNewChat = jest.fn();
      rerender(
        <CopilotChatTabs
          tabs={[PRICING, SOURCES]}
          onSelect={jest.fn()}
          onClose={jest.fn()}
          onNewChat={onNewChat}
        />
      );
      const newChat = screen.getByRole("button", { name: "New chat" });
      expect(
        screen.getByRole("tablist").compareDocumentPosition(newChat) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      fireEvent.click(newChat);
      expect(onNewChat).toHaveBeenCalledTimes(1);
    });

    it(`scrolls the open chat's tab into view when it changes, so a narrow pane still shows which chat is open (${ISSUE_1162})`, () => {
      const scrollIntoView = jest.spyOn(Element.prototype, "scrollIntoView");
      const { rerender } = renderTabs([PRICING, SOURCES]);
      expect(scrollIntoView.mock.contexts).toEqual([screen.getByRole("tab", { name: /Pricing/ })]);

      rerender(
        <CopilotChatTabs
          tabs={[
            { ...PRICING, active: false },
            { ...SOURCES, active: true },
          ]}
          onSelect={jest.fn()}
          onClose={jest.fn()}
        />
      );

      expect(scrollIntoView.mock.contexts.at(-1)).toBe(
        screen.getByRole("tab", { name: /Sources/ })
      );
    });

    it(`keeps the strip with its New chat button when it has no tabs, so a chat is never left without a header (${ISSUE_1162})`, () => {
      renderTabs([], jest.fn());

      expect(screen.getAllByRole("tablist")).toHaveLength(1);
      expect(screen.queryAllByRole("tab")).toHaveLength(0);
      expect(screen.getByRole("button", { name: "New chat" })).toBeTruthy();
    });
  });
});
