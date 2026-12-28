import { ChatBookmarkMenuItem } from "@/agentMode/ui/ChatBookmarkMenuItem";
import type { ChatBookmarkState } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSettingsValue } from "@/settings/model";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  Bug,
  Download,
  FileText,
  Link,
  MoreHorizontal,
  Power,
  SquarePen,
} from "lucide-react";
import React, { useCallback, useState } from "react";

// An empty chat has no note to link, bookmark, or archive, so its items stay visible but explain why they are off.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/702
const NeedsMessageMenuItem: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div>
        <DropdownMenuItem disabled>{children}</DropdownMenuItem>
      </div>
    </TooltipTrigger>
    <TooltipContent side="left">Send a message to the chat first.</TooltipContent>
  </Tooltip>
);

interface AgentChatControlsProps {
  onSaveAsNote?: () => void | Promise<void>;
  onOpenChatNote?: () => void | Promise<void>;
  onCopyChatLink?: () => void | Promise<void>;
  getChatBookmarkState?: () => Promise<ChatBookmarkState>;
  onSetChatBookmarked?: (bookmarked: boolean) => Promise<void>;
  chatArchived?: boolean;
  onSetChatArchived?: (archived: boolean) => Promise<void>;
  onReportError?: () => void;
  onRenameChat?: () => void;
  onShutDownChat?: () => void;
  usageMeter?: React.ReactNode;
  tasksIndicator?: React.ReactNode;
  className?: string;
}

export const AgentChatControls: React.FC<AgentChatControlsProps> = ({
  onSaveAsNote,
  onOpenChatNote,
  onCopyChatLink,
  getChatBookmarkState,
  onSetChatBookmarked,
  chatArchived,
  onSetChatArchived,
  onReportError,
  onRenameChat,
  onShutDownChat,
  usageMeter,
  tasksIndicator,
  className,
}) => {
  const settings = useSettingsValue();
  const [moreActionsBody, setMoreActionsBody] = useState<HTMLElement | null>(null);
  const trackMoreActionsBody = useCallback(
    (node: HTMLButtonElement | null) => setMoreActionsBody(node?.ownerDocument.body ?? null),
    []
  );

  return (
    <div className={cn("tw-flex tw-w-full tw-items-center tw-justify-between tw-p-1", className)}>
      <div className="tw-ml-1 tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-1">
        {tasksIndicator}
      </div>
      <div className="tw-flex tw-items-center tw-gap-1">
        {usageMeter}
        {!settings.autosaveChat && onSaveAsNote && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost2"
                size="icon"
                aria-label="Save chat as note"
                onClick={() => void onSaveAsNote()}
              >
                <Download className="tw-size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Save chat as note</TooltipContent>
          </Tooltip>
        )}
        {onShutDownChat && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost2"
                size="icon"
                aria-label="More actions"
                ref={trackMoreActionsBody}
              >
                <MoreHorizontal className="tw-size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" container={moreActionsBody}>
              {onRenameChat && (
                <DropdownMenuItem onSelect={onRenameChat}>
                  <SquarePen />
                  Rename
                </DropdownMenuItem>
              )}
              {onOpenChatNote && (
                <DropdownMenuItem onSelect={() => void onOpenChatNote()}>
                  <FileText />
                  Open chat note
                </DropdownMenuItem>
              )}
              {onCopyChatLink ? (
                <DropdownMenuItem onSelect={() => void onCopyChatLink()}>
                  <Link />
                  Copy chat link
                </DropdownMenuItem>
              ) : (
                <NeedsMessageMenuItem>
                  <Link />
                  Copy chat link
                </NeedsMessageMenuItem>
              )}
              {onSetChatBookmarked &&
                (getChatBookmarkState ? (
                  <ChatBookmarkMenuItem
                    getBookmarkState={getChatBookmarkState}
                    onSetBookmarked={safeAsyncHandler(onSetChatBookmarked)}
                  />
                ) : (
                  <NeedsMessageMenuItem>
                    <Bookmark />
                    Add to bookmarks
                  </NeedsMessageMenuItem>
                ))}
              <DropdownMenuSeparator className="tw-mx-1.5" />
              {onSetChatArchived ? (
                <DropdownMenuItem
                  onSelect={() => safeAsyncHandler(onSetChatArchived)(!chatArchived)}
                >
                  {chatArchived ? <ArchiveRestore /> : <Archive />}
                  {chatArchived ? "Unarchive chat" : "Archive chat"}
                </DropdownMenuItem>
              ) : (
                <NeedsMessageMenuItem>
                  <Archive />
                  Archive chat
                </NeedsMessageMenuItem>
              )}
              <DropdownMenuItem onSelect={onShutDownChat}>
                <Power />
                Shut down
              </DropdownMenuItem>
              {/* A report from here names the chat's agent, model and session, so only a host with a chat offers it.
                  https://github.com/Brevilabs/obsidian-copilot-private/issues/672 */}
              {onReportError && (
                <DropdownMenuItem onSelect={onReportError}>
                  <Bug />
                  Report an issue
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
};
