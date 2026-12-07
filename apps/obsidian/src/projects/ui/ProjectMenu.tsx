import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, FolderSearch, List, Settings } from "lucide-react";
import React, { useRef } from "react";

interface ProjectMenuProps {
  projectName: string;
  onOpenSettings?: () => void;
  onRevealFolder?: () => void;
  changedFileCount: number;
  onOpenInfo?: () => void;
  triggerRef?: React.Ref<HTMLButtonElement>;
}

export function ProjectMenu({
  projectName,
  onOpenSettings,
  onRevealFolder,
  changedFileCount,
  onOpenInfo,
  triggerRef,
}: ProjectMenuProps): React.ReactElement {
  const infoRequestedRef = useRef(false);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          variant="ghost2"
          size="icon"
          aria-label={`${projectName} options`}
          className="tw-size-6 tw-shrink-0 tw-text-muted hover:tw-text-normal"
        >
          <ChevronDown className="tw-size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="tw-w-56"
        onCloseAutoFocus={(event) => {
          // Project info opens its popover only after the menu has closed and handed focus back, or that focus would dismiss it.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
          if (!infoRequestedRef.current) return;
          infoRequestedRef.current = false;
          event.preventDefault();
          onOpenInfo?.();
        }}
      >
        {onOpenInfo && (
          <>
            <DropdownMenuItem
              onSelect={() => {
                infoRequestedRef.current = true;
              }}
            >
              <List />
              <span className="tw-flex-1">Project info</span>
              {changedFileCount > 0 && (
                <span className="tw-text-ui-smaller tw-text-faint">{changedFileCount} changed</span>
              )}
            </DropdownMenuItem>
            {(onOpenSettings || onRevealFolder) && <DropdownMenuSeparator />}
          </>
        )}
        {onOpenSettings && (
          <DropdownMenuItem onSelect={onOpenSettings}>
            <Settings />
            Project settings
          </DropdownMenuItem>
        )}
        {onRevealFolder && (
          <DropdownMenuItem onSelect={onRevealFolder}>
            <FolderSearch />
            Reveal in vault
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
