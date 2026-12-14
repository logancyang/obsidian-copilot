import { TOP_LINE_BUTTON } from "@/agentMode/ui/home/CopilotHomeFrame";
import { useRelevantNotesPaneOpen } from "@/agentMode/ui/useRelevantNotesPaneOpen";
import { RelevantNotes } from "@/components/chat-components/RelevantNotes";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Link, Waypoints } from "lucide-react";
import React, { useRef, useState } from "react";

export interface RelevantNotesListButtonProps {
  onOpenPane: () => void;
  container: HTMLElement | null;
  children: React.ReactNode;
}

export function RelevantNotesListButton({
  onOpenPane,
  container,
  children,
}: RelevantNotesListButtonProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const handedOff = useRef(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) handedOff.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          // A press inside the home switches the list to the chat's context unless it lands on a marked Relevant Notes control.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
          data-relevant-notes
          variant="ghost2"
          size="icon"
          aria-label="Relevant notes"
          className={TOP_LINE_BUTTON}
        >
          <Waypoints className="tw-size-4" />
        </Button>
      </PopoverTrigger>
      {/* The header is a size container, which the list's positioning takes for its frame though the browser does not,
          so the list is drawn in the home's root and opens from the bottom of the header, which frames this anchor.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1146 */}
      <PopoverAnchor className="tw-absolute tw-inset-x-2 tw-top-full" />
      <PopoverContent
        data-relevant-notes
        container={container}
        side="bottom"
        align="start"
        sideOffset={0}
        avoidCollisions={false}
        collisionBoundary={container}
        collisionPadding={8}
        // A click that makes Copilot Chat the active pane moves the cursor into its input just after the list opens, which would close the list at once.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
        onFocusOutside={(event) => event.preventDefault()}
        // Focus on the first control would draw its ring on a mouse open; on the list, Tab still reaches every control.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus({ preventScroll: true });
        }}
        // The cursor can sit in the chat input while the list is open, and Esc there must only close the list.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
        onEscapeKeyDown={(event) => event.stopPropagation()}
        // Open in separate pane hides this button, so focus goes where the caller puts it rather than to a button that is about to go.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
        onCloseAutoFocus={(event) => {
          if (handedOff.current) event.preventDefault();
        }}
        className="tw-flex tw-max-h-[min(400px,var(--radix-popover-content-available-height))] tw-w-[var(--radix-popover-trigger-width)] tw-flex-col tw-overflow-hidden tw-rounded-[8px] tw-p-0 tw-pb-1 tw-shadow-[shadow:var(--menu-shadow)]"
      >
        <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
        <div className="tw-my-1 tw-h-px tw-shrink-0 tw-bg-[var(--background-modifier-border)]" />
        <button
          type="button"
          onClick={() => {
            handedOff.current = true;
            setOpen(false);
            onOpenPane();
          }}
          className="clickable-icon tw-flex tw-h-8 tw-w-full tw-shrink-0 tw-items-center tw-justify-start tw-gap-2 tw-rounded-[6px] tw-px-[18px] tw-py-0 tw-text-ui-small tw-text-muted tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&_svg]:tw-opacity-100"
        >
          <Link className="tw-size-3.5 tw-shrink-0" />
          Open in separate pane
        </button>
      </PopoverContent>
    </Popover>
  );
}

export interface CopilotHomeRelevantNotesProps {
  app: Parameters<typeof useRelevantNotesPaneOpen>[0];
  onOpenPane: () => void;
  container: HTMLElement | null;
  onAddToChat: React.ComponentProps<typeof RelevantNotes>["onAddToChat"];
}

export function CopilotHomeRelevantNotes({
  app,
  onOpenPane,
  container,
  onAddToChat,
}: CopilotHomeRelevantNotesProps): React.ReactElement | null {
  // The Relevant Notes pane already shows the same notes, so the home hides its button while the pane is open.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
  const paneOpen = useRelevantNotesPaneOpen(app);
  if (paneOpen) return null;
  return (
    <RelevantNotesListButton onOpenPane={onOpenPane} container={container}>
      <RelevantNotes
        // The shared list fills a fixed-height shelf or pane; over the home it takes the height of its notes, up to the list's cap.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
        className="[&>div:last-child>div]:tw-static [&>div:last-child]:tw-overflow-y-auto"
        onAddToChat={onAddToChat}
      />
    </RelevantNotesListButton>
  );
}
