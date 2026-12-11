import { useComposerFocusAfterNewChat } from "@/agentMode/ui/hooks/useComposerFocusAfterNewChat";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import { ChatInputProvider, useChatInput } from "@/context/ChatInputContext";
import { act, renderHook } from "@testing-library/react";
import React, { useEffect } from "react";

function FocusRegistrar({ onFocus }: { onFocus: () => void }) {
  const { registerFocusHandler } = useChatInput();
  useEffect(() => {
    registerFocusHandler(onFocus);
  }, [registerFocusHandler, onFocus]);
  return null;
}

function renderInChat(focus: () => void, eventTarget?: EventTarget) {
  return renderHook(
    ({ sessionId }: { sessionId: string }) => useComposerFocusAfterNewChat(sessionId),
    {
      initialProps: { sessionId: "chat-1" },
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <EventTargetContext.Provider value={eventTarget}>
          <ChatInputProvider>
            <FocusRegistrar onFocus={focus} />
            {children}
          </ChatInputProvider>
        </EventTargetContext.Provider>
      ),
    }
  );
}

describe("useComposerFocusAfterNewChat", () => {
  describe("useComposerFocusAfterNewChat()", () => {
    it("focuses the input once the chat New chat started is shown, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", () => {
      const focus = jest.fn();
      const { result, rerender } = renderInChat(focus);

      act(() => result.current());
      expect(focus).not.toHaveBeenCalled();
      rerender({ sessionId: "chat-2" });

      expect(focus).toHaveBeenCalledTimes(1);
    });

    it("leaves focus alone when another chat is shown without New chat, such as on a chat tab switch", () => {
      const focus = jest.fn();
      const { rerender } = renderInChat(focus);

      rerender({ sessionId: "chat-2" });
      rerender({ sessionId: "chat-1" });

      expect(focus).not.toHaveBeenCalled();
    });

    it("focuses the input once a chat started from outside the view, such as from Copilot search, is shown, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1142", () => {
      const focus = jest.fn();
      const eventTarget = new ChatViewEventTarget();
      const { rerender } = renderInChat(focus, eventTarget);

      eventTarget.queueNewChatFocus();
      expect(focus).not.toHaveBeenCalled();
      rerender({ sessionId: "chat-2" });
      rerender({ sessionId: "chat-3" });

      expect(focus).toHaveBeenCalledTimes(1);
    });

    it("focuses only once per New chat", () => {
      const focus = jest.fn();
      const { result, rerender } = renderInChat(focus);

      act(() => result.current());
      rerender({ sessionId: "chat-2" });
      rerender({ sessionId: "chat-3" });

      expect(focus).toHaveBeenCalledTimes(1);
    });
  });
});
