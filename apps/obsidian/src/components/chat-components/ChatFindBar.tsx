import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatFind } from "@/hooks/useChatFind";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import React, { useEffect, useRef } from "react";

interface ChatFindBarProps {
  find: ChatFind;
}

function findStatus(query: string, current: number, total: number): string {
  if (!query) return "";
  return total === 0 ? "No results" : `${current + 1} of ${total}`;
}

export function ChatFindBar({ find }: ChatFindBarProps) {
  const { focusRequest, query, current, total, next, previous, close } = find;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, [focusRequest]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    // Escape also closes Find after a click moves focus to a match button. https://github.com/logancyang/obsidian-copilot/issues/4867
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && event.target === inputRef.current) {
      event.preventDefault();
      if (event.shiftKey) previous();
      else next();
    }
  };

  return (
    <div
      role="search"
      onKeyDown={handleKeyDown}
      className="tw-flex tw-h-[42px] tw-shrink-0 tw-items-center tw-gap-1 tw-bg-primary tw-px-2 tw-duration-150 tw-animate-in tw-slide-in-from-top-full motion-reduce:tw-animate-none"
    >
      <div className="tw-relative tw-min-w-0 tw-flex-1">
        <Input
          ref={inputRef}
          label="Find in chat"
          placeholder="Find in chat"
          value={query}
          onChange={(event) => find.setQuery(event.target.value)}
          className="!tw-h-7 !tw-pl-2 !tw-pr-24 placeholder-shown:!tw-pr-3"
        />
        <span
          aria-live="polite"
          className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-2 tw-flex tw-items-center tw-whitespace-nowrap tw-text-xs tw-tabular-nums tw-text-muted"
        >
          {findStatus(query, current, total)}
        </span>
      </div>
      <Button
        variant="ghost2"
        size="icon"
        aria-label="Previous match"
        disabled={total === 0}
        onClick={previous}
      >
        <ChevronUp className="tw-size-4" />
      </Button>
      <Button
        variant="ghost2"
        size="icon"
        aria-label="Next match"
        disabled={total === 0}
        onClick={next}
      >
        <ChevronDown className="tw-size-4" />
      </Button>
      <Button variant="ghost2" size="icon" aria-label="Close find" onClick={close}>
        <X className="tw-size-4" />
      </Button>
    </div>
  );
}
