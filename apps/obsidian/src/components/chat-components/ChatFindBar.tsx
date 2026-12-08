import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatFind } from "@/hooks/useChatFind";
import { cn } from "@/lib/utils";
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
  const { open, focusRequest, query, current, total, next, previous, close } = find;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, [open, focusRequest]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.shiftKey) previous();
      else next();
    }
  };

  return (
    <div className="tw-pointer-events-none tw-absolute tw-inset-0 tw-overflow-hidden">
      <div
        role="search"
        className={cn(
          "tw-flex tw-size-full tw-items-center tw-gap-1 tw-bg-primary tw-px-2 tw-duration-150 tw-ease-out",
          // The bar turns visible at once so its input can take focus, and hides only after it slides away. https://github.com/logancyang/obsidian-copilot/issues/4867
          open
            ? "tw-pointer-events-auto tw-translate-y-0 tw-transition-transform"
            : "tw-invisible -tw-translate-y-full tw-transition-[transform,visibility]"
        )}
      >
        <Input
          ref={inputRef}
          label="Find in chat"
          placeholder="Find in chat"
          value={query}
          onChange={(event) => find.setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          className="!tw-h-7 tw-min-w-0 tw-flex-1"
        />
        <span aria-live="polite" className="tw-shrink-0 tw-text-xs tw-tabular-nums tw-text-muted">
          {findStatus(query, current, total)}
        </span>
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
    </div>
  );
}
