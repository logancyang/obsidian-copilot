import { CopilotChatBar, type CopilotChatBarProps } from "@/agentMode/ui/home/CopilotChatBar";
import { useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const MAYA = { name: "Maya", faceSrc: "app://faces/maya", title: "Research partner" };

const pickedChats: string[] = [];
function listOfOneChat(closeList: () => void): React.ReactNode {
  return (
    <button
      type="button"
      onClick={() => {
        pickedChats.push("Launch plan");
        closeList();
      }}
    >
      Launch plan
    </button>
  );
}

const observedForResize = new Set<Element>();

class FakeResizeObserver {
  observe(target: Element): void {
    observedForResize.add(target);
  }
  unobserve(): void {}
  disconnect(): void {}
}

function renderBar(props: Partial<CopilotChatBarProps> = {}) {
  const onBack = jest.fn();
  const onOpenProfile = jest.fn();
  const element = (next: Partial<CopilotChatBarProps>) => (
    <CopilotChatBar
      title="Pricing page copy"
      backendId="claude"
      teammate={MAYA}
      onBack={onBack}
      onOpenProfile={onOpenProfile}
      needYouCount={0}
      othersRunning={false}
      chats={listOfOneChat}
      {...props}
      {...next}
    />
  );
  const view = render(element({}));
  return {
    ...view,
    onBack,
    onOpenProfile,
    rerender: (next: Partial<CopilotChatBarProps>) => view.rerender(element(next)),
  };
}

function chatsButton(): HTMLElement {
  return screen.getByRole("button", { name: /^Chats/ });
}

async function openChats(): Promise<void> {
  chatsButton().focus();
  fireEvent.click(chatsButton());
  await screen.findByRole("dialog");
}

function bar(): HTMLElement {
  return screen.getByRole("button", { name: "Back" }).parentElement!;
}

describe("CopilotChatBar", () => {
  beforeEach(() => {
    (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  });

  afterEach(() => {
    jest.useRealTimers();
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    observedForResize.clear();
  });

  describe("CopilotChatBar()", () => {
    it(`starts with Back, then the teammate's face without the name, then the chat's title (${ISSUE})`, () => {
      renderBar();

      const [back, face, title] = Array.from(bar().children);
      expect(back.getAttribute("aria-label")).toBe("Back");
      expect(face.querySelector("img[src='app://faces/maya']")).not.toBeNull();
      expect(face.textContent).not.toContain("Maya Research partner");
      expect(title.textContent).toBe("Pricing page copy");
    });

    it(`stands 42px tall with 12px at each end and a 14px title, so its controls have room around them on a large pane (${ISSUE})`, () => {
      renderBar();

      expect(bar().className).toMatch(/(^| )tw-h-\[42px\]( |$)/);
      expect(bar().className).toMatch(/(^| )tw-px-3( |$)/);
      expect(bar().className).toMatch(/(^| )tw-items-center( |$)/);
      expect(screen.getByText("Pricing page copy").className).toMatch(/(^| )tw-text-sm( |$)/);
    });

    it(`goes back to the home from Back (${ISSUE})`, () => {
      const { onBack } = renderBar();

      fireEvent.click(screen.getByRole("button", { name: "Back" }));

      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it("starts a fresh chat from New chat to the right of Chats (https://github.com/Brevilabs/obsidian-copilot-private/issues/1154)", () => {
      const { onBack } = renderBar();
      const newChat = screen.getByRole("button", { name: "New chat" });
      expect(chatsButton().nextElementSibling).toBe(newChat);

      fireEvent.click(newChat);

      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it(`shows the teammate's name, title and the chat they are working in when pointing at the face, and opens the teammate's profile from it (${ISSUE})`, async () => {
      const { onOpenProfile } = renderBar();
      const face = screen.getByRole("button", { name: "Maya" });

      fireEvent.focus(face);
      expect((await screen.findByRole("tooltip")).textContent).toBe(
        "MayaResearch partnerWorking with you in Pricing page copy"
      );
      fireEvent.click(face);

      expect(onOpenProfile).toHaveBeenCalledTimes(1);
    });

    it(`shows a Copilot chat's agent icon in place of a face, which opens nothing (${ISSUE})`, () => {
      const { onOpenProfile } = renderBar({ teammate: undefined });

      expect(screen.queryByRole("button", { name: "Copilot" })).toBeNull();
      fireEvent.click(bar().children[1]);
      expect(bar().children[1].tagName.toLowerCase()).toBe("svg");
      expect(onOpenProfile).not.toHaveBeenCalled();
    });

    it(`lets only the title give way in a narrow bar, so a long title ends in an ellipsis and nothing after it is pushed out (${ISSUE})`, () => {
      renderBar({ title: "A title long enough to run past the end of a 360 pixel wide sidebar" });

      const children = Array.from(bar().children);
      const title = screen.getByText(/A title long enough/);
      expect(title.className).toMatch(/tw-truncate/);
      expect(title.className).toMatch(/tw-min-w-0/);
      for (const child of children.filter((child) => child !== title)) {
        expect(child.className).toMatch(/tw-shrink-0/);
      }
      expect(children.at(-2)).toBe(chatsButton());
      expect(children.at(-1)).toBe(screen.getByRole("button", { name: "New chat" }));
    });

    it(`shows Chats with a count of the other chats that need the user, read as "2 need you", and no count at zero (${ISSUE})`, () => {
      const { rerender } = renderBar({ needYouCount: 2 });
      expect(chatsButton().textContent).toBe("Chats2 need you");

      rerender({ needYouCount: 1 });
      expect(chatsButton().textContent).toBe("Chats1 needs you");

      rerender({ needYouCount: 0 });
      expect(chatsButton().textContent).toBe("Chats");
    });

    it(`shows a spinner in the count's place while another chat runs and none needs the user, read as "Chats responding", and nothing once none runs (${ISSUE})`, () => {
      const { rerender } = renderBar({ othersRunning: true });
      expect(screen.getByRole("button", { name: "Chats responding" })).toBe(chatsButton());
      expect(chatsButton().querySelector(".tw-animate-spin")).not.toBeNull();

      rerender({ othersRunning: false });
      expect(chatsButton().textContent).toBe("Chats");
      expect(chatsButton().querySelector(".tw-animate-spin")).toBeNull();
    });

    it(`shows the count and no spinner when another chat needs the user while others run (${ISSUE})`, () => {
      renderBar({ needYouCount: 1, othersRunning: true });

      expect(chatsButton().textContent).toBe("Chats1 needs you");
      expect(chatsButton().querySelector(".tw-animate-spin")).toBeNull();
    });

    it(`opens the list of the other chats from Chats with the focus left on Chats, so Tab goes on into the list (${ISSUE})`, async () => {
      renderBar();

      await openChats();

      expect(chatsButton().getAttribute("aria-expanded")).toBe("true");
      const chat = screen.getByRole("button", { name: "Launch plan" });
      expect(document.activeElement).toBe(chatsButton());
      expect(
        chatsButton().compareDocumentPosition(chat) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it(`goes back from the list's first chat to Chats on Shift+Tab rather than around to its last chat, so Shift+Tab leaves the list as Tab entered it (${ISSUE})`, async () => {
      renderBar({
        chats: () => (
          <>
            <button type="button">Launch plan</button>
            <button type="button">Weekly review</button>
          </>
        ),
      });
      await openChats();
      const first = screen.getByRole("button", { name: "Launch plan" });
      first.focus();

      fireEvent.keyDown(first, { key: "Tab", shiftKey: true });

      expect(document.activeElement).toBe(chatsButton());
      expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it(`drops the list from the bar's right end, 8px in from the pane's side, 460px wide or the bar's width less 16px, framed by a 1px theme border and a soft theme shadow, and hands its chats the room from 6px under the bar down to 8px above the pane's bottom, over the input (${ISSUE})`, async () => {
      const rect = (top: number, bottom: number) =>
        ({
          top,
          bottom,
          left: 0,
          right: 376,
          width: 376,
          height: bottom - top,
          x: 0,
          y: top,
        }) as DOMRect;
      const viewport = jest
        .spyOn(document.documentElement, "clientHeight", "get")
        .mockReturnValue(800);
      const rooms: Array<HTMLElement | null> = [];
      const { container } = renderBar({
        chats: (_closeList, room) => {
          rooms.push(room);
          return <button type="button">Launch plan</button>;
        },
      });
      jest.spyOn(container, "getBoundingClientRect").mockReturnValue(rect(0, 716));
      jest.spyOn(container, "clientHeight", "get").mockReturnValue(716);
      jest.spyOn(bar(), "getBoundingClientRect").mockReturnValue(rect(0, 42));

      await openChats();

      const list = screen.getByRole("dialog");
      await waitFor(() =>
        expect(list.parentElement!.style.getPropertyValue("--radix-popper-available-height")).toBe(
          "660px"
        )
      );
      expect(list.getAttribute("data-align")).toBe("end");
      expect(list.className).toContain(
        "tw-w-[min(460px,calc(var(--radix-popover-trigger-width)-16px))]"
      );
      expect(rooms.at(-1)).toBe(list);
      expect(
        screen.getByRole("button", { name: "Launch plan" }).parentElement!.className.split(" ")
      ).toEqual(
        expect.arrayContaining([
          "tw-border",
          "tw-border-border",
          "tw-shadow-[0_12px_32px_var(--background-modifier-box-shadow)]",
        ])
      );
      viewport.mockRestore();
    });

    it(`stops the list's room at 37rem, about six two-line preview cards at Obsidian's default font size and as many at any font size, or at the room under the bar when that is shorter, so a tall pane never lists every chat (${ISSUE})`, async () => {
      renderBar();

      await openChats();

      expect(screen.getByRole("dialog").className.split(" ")).toContain(
        "tw-h-[min(var(--radix-popover-content-available-height),37rem)]"
      );
    });

    it(`counts the list again when the font size changes, but never because its own chats came and went, so the count settles in one pass with no ResizeObserver loop (${ISSUE})`, async () => {
      const COUNTED = {};
      function CountedChats({ room }: { room: HTMLElement | null }) {
        useHomeChatRoom(room, COUNTED);
        return <button type="button">Launch plan</button>;
      }
      renderBar({ chats: (_closeList, room) => <CountedChats room={room} /> });

      await openChats();

      const room = screen.getByRole("dialog");
      const list = screen.getByRole("button", { name: "Launch plan" });
      const watched = [...observedForResize].filter(
        (target) => target !== room && room.contains(target)
      );
      expect(observedForResize.has(room)).toBe(true);
      const sizedByChats = watched.filter(
        (target) => target.contains(list) && !target.classList.contains("tw-h-full")
      );
      expect(sizedByChats).toEqual([]);
      expect(watched.some((target) => !target.contains(list))).toBe(true);
    });

    it(`closes the list when a chat in it is chosen, without taking the focus back to Chats from the chosen chat's input (${ISSUE})`, async () => {
      jest.useFakeTimers();
      pickedChats.length = 0;
      renderBar();
      await openChats();
      const chat = screen.getByRole("button", { name: "Launch plan" });
      chat.focus();

      fireEvent.click(chat);
      act(() => jest.runOnlyPendingTimers());

      expect(pickedChats).toEqual(["Launch plan"]);
      expect(screen.queryByRole("button", { name: "Launch plan" })).toBeNull();
      expect(chatsButton().getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).not.toBe(chatsButton());
    });

    it(`closes the list on Escape and puts the focus back on Chats (${ISSUE})`, async () => {
      renderBar();
      await openChats();
      const chat = screen.getByRole("button", { name: "Launch plan" });
      chat.focus();

      fireEvent.keyDown(chat, { key: "Escape" });

      expect(screen.queryByRole("button", { name: "Launch plan" })).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(chatsButton()));
    });

    it(`closes the list on a click outside it and leaves the focus where the user clicked (${ISSUE})`, async () => {
      jest.useFakeTimers();
      renderBar();
      const input = document.body.appendChild(document.createElement("textarea"));
      await openChats();
      act(() => jest.runOnlyPendingTimers());

      fireEvent.pointerDown(input);
      input.focus();
      act(() => jest.runOnlyPendingTimers());

      expect(screen.queryByRole("button", { name: "Launch plan" })).toBeNull();
      expect(document.activeElement).toBe(input);
      input.remove();
    });

    it(`keeps the list open when the cursor moves without a click, as when a click on Chats makes Copilot Chat the active pane (${ISSUE})`, async () => {
      renderBar();
      const input = document.body.appendChild(document.createElement("textarea"));
      await openChats();

      input.focus();

      expect(screen.getByRole("button", { name: "Launch plan" })).toBeTruthy();
      input.remove();
    });

    it(`closes only the list on Escape with the cursor in the chat's input, so the input's own Escape, which stops a running reply, does not run (${ISSUE})`, async () => {
      renderBar();
      const input = document.body.appendChild(document.createElement("textarea"));
      const inputEscape = jest.fn();
      input.addEventListener("keydown", inputEscape);
      await openChats();
      input.focus();

      fireEvent.keyDown(input, { key: "Escape" });

      expect(screen.queryByRole("button", { name: "Launch plan" })).toBeNull();
      expect(inputEscape).not.toHaveBeenCalled();
      input.remove();
    });

    it(`keeps the list open under a dialog opened from one of its chats, so the dialog's clicks and Escape return to that chat (${ISSUE})`, async () => {
      jest.useFakeTimers();
      renderBar();
      const dialog = document.body.appendChild(document.createElement("div"));
      dialog.className = "modal-container";
      const cancel = dialog.appendChild(document.createElement("button"));
      const dialogEscape = jest.fn();
      cancel.addEventListener("keydown", dialogEscape);
      await openChats();
      act(() => jest.runOnlyPendingTimers());

      fireEvent.pointerDown(cancel);
      fireEvent.keyDown(cancel, { key: "Escape" });
      act(() => jest.runOnlyPendingTimers());

      expect(screen.getByRole("button", { name: "Launch plan" })).toBeTruthy();
      expect(dialogEscape).toHaveBeenCalled();
      dialog.remove();
      fireEvent.keyDown(chatsButton(), { key: "Escape" });
      act(() => jest.runOnlyPendingTimers());
    });

    it(`keeps the list open under a dialog whose elements belong to another window, as in a popout window, so its clicks still return to that chat (${ISSUE})`, async () => {
      jest.useFakeTimers();
      renderBar();
      const popout = document.body.appendChild(document.createElement("iframe"));
      const popoutDocument = popout.contentDocument!;
      const dialog = document.body.appendChild(popoutDocument.createElement("div"));
      dialog.className = "modal-container";
      const cancel = dialog.appendChild(popoutDocument.createElement("button"));
      await openChats();
      act(() => jest.runOnlyPendingTimers());

      fireEvent.pointerDown(cancel);
      act(() => jest.runOnlyPendingTimers());

      expect(screen.getByRole("button", { name: "Launch plan" })).toBeTruthy();
      dialog.remove();
      popout.remove();
      fireEvent.keyDown(chatsButton(), { key: "Escape" });
      act(() => jest.runOnlyPendingTimers());
    });
  });
});
