import { useChatInput } from "@/context/ChatInputContext";
import { useCallback, useEffect, useRef } from "react";

export function useComposerFocusAfterNewChat(sessionId: string): () => void {
  const { focusInput } = useChatInput();
  const startedNewChat = useRef(false);

  useEffect(() => {
    if (!startedNewChat.current) return;
    startedNewChat.current = false;
    // New chat swaps in a new input and removes the button that had focus, which drops focus to the page.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    focusInput();
  }, [sessionId, focusInput]);

  return useCallback(() => {
    startedNewChat.current = true;
  }, []);
}
