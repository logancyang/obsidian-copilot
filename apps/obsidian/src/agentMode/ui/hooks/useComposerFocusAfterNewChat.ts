import { ChatViewEventTarget, EventTargetContext } from "@/context";
import { useChatInput } from "@/context/ChatInputContext";
import { useCallback, useContext, useEffect, useRef } from "react";

export function useComposerFocusAfterNewChat(sessionId: string): () => void {
  const { focusInput } = useChatInput();
  const eventTarget = useContext(EventTargetContext);
  const startedNewChat = useRef(false);
  const shownSessionId = useRef(sessionId);

  useEffect(() => {
    if (shownSessionId.current === sessionId) return;
    shownSessionId.current = sessionId;
    // A chat started from outside the view (Copilot search, the New chat command) asks for focus through the view's event target.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
    const queued = eventTarget instanceof ChatViewEventTarget && eventTarget.consumeNewChatFocus();
    if (!startedNewChat.current && !queued) return;
    startedNewChat.current = false;
    // New chat swaps in a new input and removes the button that had focus, which drops focus to the page.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    focusInput();
  }, [sessionId, focusInput, eventTarget]);

  return useCallback(() => {
    startedNewChat.current = true;
  }, []);
}
