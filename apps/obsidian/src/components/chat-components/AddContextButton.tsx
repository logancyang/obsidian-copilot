import React, { useState } from "react";
import { Plus } from "lucide-react";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AtMentionTypeahead } from "./AtMentionTypeahead";
import type { AtMentionSelection } from "./hooks/useAtMentionCategories";

interface AddContextButtonProps {
  onSelect: (selection: AtMentionSelection) => void;
  showTools?: boolean;
  currentActiveFile: NoteRef | null;
  lexicalEditorRef?: React.RefObject<{ focus: () => void }>;
}

export const AddContextButton: React.FC<AddContextButtonProps> = ({
  onSelect,
  showTools = false,
  currentActiveFile,
  lexicalEditorRef,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                variant="ghost2"
                size="icon"
                className="tw-text-muted hover:tw-text-accent"
                aria-label="Add context"
              >
                <Plus className="tw-size-4" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent className="tw-px-1 tw-py-0.5">Add context</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent
        className="tw-w-[400px] tw-p-0"
        align="start"
        side="top"
        sideOffset={4}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          lexicalEditorRef?.current?.focus();
        }}
      >
        <AtMentionTypeahead
          isOpen={open}
          onClose={() => setOpen(false)}
          onSelect={onSelect}
          showTools={showTools}
          currentActiveFile={currentActiveFile}
        />
      </PopoverContent>
    </Popover>
  );
};
