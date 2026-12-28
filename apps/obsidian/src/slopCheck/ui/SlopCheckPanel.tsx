import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { SlopCheckBar, type SlopCheckActions } from "@/slopCheck/ui/SlopCheckBar";
import type { Lang } from "@/slopCheck/ui/patterns";
import type { SlopCheckState, SlopMark } from "@/slopCheck/ui/slopCheckState";
import { SlopMarkCard } from "@/slopCheck/ui/SlopMarkCard";
import React, { useId, useRef } from "react";

export interface OpenedMark {
  mark: SlopMark;
  lang: Lang;
  box: () => DOMRect;
}

export interface SlopCheckPanelProps extends SlopCheckActions {
  state: SlopCheckState;
  startsExpanded: boolean;
  currentMark?: number;
  opened: OpenedMark | null;
  boundary: Element;
  onDismiss: (mark: SlopMark) => void;
  onCloseCard: () => void;
}

export function SlopCheckPanel({
  opened,
  boundary,
  onDismiss,
  onCloseCard,
  ...bar
}: SlopCheckPanelProps) {
  const titleId = useId();
  const barRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={barRef}>
        <SlopCheckBar {...bar} />
      </div>
      {opened && (
        <Popover open onOpenChange={(open) => !open && onCloseCard()}>
          <PopoverAnchor
            virtualRef={{
              current: { getBoundingClientRect: opened.box },
            }}
          />
          <PopoverContent
            aria-labelledby={titleId}
            side="bottom"
            align="start"
            sideOffset={8}
            collisionBoundary={boundary}
            collisionPadding={8}
            // Going to a mark scrolls the note after its card opens, so the card keeps reading where the mark is.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
            updatePositionStrategy="always"
            className="tw-max-w-[var(--radix-popover-content-available-width)] tw-p-3"
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onInteractOutside={(event) => {
              if (barRef.current?.contains(event.target as Node)) event.preventDefault();
            }}
          >
            <SlopMarkCard
              mark={opened.mark}
              lang={opened.lang}
              titleId={titleId}
              onDismiss={() => onDismiss(opened.mark)}
            />
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}
