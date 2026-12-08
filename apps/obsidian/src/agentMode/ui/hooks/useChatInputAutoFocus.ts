import { EVENT_NAMES } from "@/constants";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import { useChatInput } from "@/context/ChatInputContext";
import { useContext, useEffect } from "react";

export interface ChatInputAutoFocusOptions {
  suspended?: boolean;
}

export function useChatInputAutoFocus({ suspended = false }: ChatInputAutoFocusOptions = {}): void {
  const { focusInput } = useChatInput();
  const eventTarget = useContext(EventTargetContext);

  useEffect(() => {
    const bus = eventTarget instanceof ChatViewEventTarget ? eventTarget : null;
    // A panel covering the composer, such as the Copilot Navigator, keeps the keyboard when the chat comes back into view.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
    const focusUnlessSuspended = () => {
      if (!suspended) focusInput();
    };
    const handleVisible = () => {
      bus?.consumePendingVisible();
      focusUnlessSuspended();
    };
    eventTarget?.addEventListener(EVENT_NAMES.CHAT_IS_VISIBLE, handleVisible);
    if (bus?.consumePendingVisible()) focusUnlessSuspended();
    return () => eventTarget?.removeEventListener(EVENT_NAMES.CHAT_IS_VISIBLE, handleVisible);
  }, [eventTarget, focusInput, suspended]);
}
