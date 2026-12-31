import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import type { Lang } from "@/slopCheck/ui/patterns";
import type { SlopMark } from "@/slopCheck/ui/slopCheckState";
import { SlopMarkCard } from "@/slopCheck/ui/SlopMarkCard";
import React, { useId } from "react";

interface SlopMarkPopoverProps {
  mark: SlopMark;
  lang: Lang;
  box: () => DOMRect;
  boundary: Element;
  onDismiss: (mark: SlopMark) => void;
  onClose: () => void;
}

export function SlopMarkPopover({
  mark,
  lang,
  box,
  boundary,
  onDismiss,
  onClose,
}: SlopMarkPopoverProps) {
  const titleId = useId();
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={{ current: { getBoundingClientRect: box } }} />
      <PopoverContent
        aria-labelledby={titleId}
        side="bottom"
        align="start"
        sideOffset={8}
        collisionBoundary={boundary}
        collisionPadding={8}
        // The note can scroll while the card is open, so the card keeps reading where the mark is.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
        updatePositionStrategy="always"
        className="tw-max-w-[var(--radix-popover-content-available-width)] tw-p-3"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <SlopMarkCard mark={mark} lang={lang} titleId={titleId} onDismiss={() => onDismiss(mark)} />
      </PopoverContent>
    </Popover>
  );
}
