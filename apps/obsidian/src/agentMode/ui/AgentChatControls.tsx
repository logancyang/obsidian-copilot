import { backendRegistry } from "@/agentMode/backends/registry";
import { ChatBookmarkMenuItem } from "@/agentMode/ui/ChatBookmarkMenuItem";
import type { ChatBookmarkState } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { describeChatDelete } from "@/lib/chatDeleteText";
import { cn } from "@/lib/utils";
import {
  ChatHistoryItem,
  ChatHistoryPopover,
} from "@/components/chat-components/ChatHistoryPopover";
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
  History,
  Link,
  MessageCirclePlus,
  MoreHorizontal,
  Power,
  SquarePen,
} from "lucide-react";
import React, { useCallback, useState } from "react";

const resolveDeleteSummary = (item: ChatHistoryItem) =>
  describeChatDelete(item.backendId ? backendRegistry[item.backendId] : undefined);

const resolveHistoryIcon = (item: ChatHistoryItem) =>
  item.backendId ? backendRegistry[item.backendId]?.Icon : undefined;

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
  onNewChat?: () => void;
  onSaveAsNote?: () => void | Promise<void>;
  chatHistoryItems?: ChatHistoryItem[];
  onLoadHistory?: () => void | Promise<void>;
  onLoadChat?: (id: string) => Promise<void>;
  onUpdateChatTitle?: (id: string, newTitle: string) => Promise<void>;
  onDeleteChat?: (id: string) => Promise<void>;
  onCloseSession?: (id: string) => Promise<void>;
  openChatIds?: ReadonlySet<string>;
  runningChatIds?: ReadonlySet<string>;
  onOpenSourceFile?: (id: string) => Promise<void>;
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
  onNewChat,
  onSaveAsNote,
  chatHistoryItems,
  onLoadHistory,
  onLoadChat,
  onUpdateChatTitle,
  onDeleteChat,
  onCloseSession,
  openChatIds,
  runningChatIds,
  onOpenSourceFile,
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
  const historyAvailable = Boolean(
    chatHistoryItems && onLoadChat && onUpdateChatTitle && onDeleteChat
  );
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
        {onNewChat && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost2" size="icon" aria-label="New chat" onClick={onNewChat}>
                <MessageCirclePlus className="tw-size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>New chat</TooltipContent>
          </Tooltip>
        )}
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
        {historyAvailable && (
          <Tooltip>
            <ChatHistoryPopover
              chatHistory={chatHistoryItems!}
              onUpdateTitle={onUpdateChatTitle!}
              onDeleteChat={onDeleteChat!}
              onCloseSession={onCloseSession}
              openChatIds={openChatIds}
              runningChatIds={runningChatIds}
              onLoadChat={onLoadChat}
              onOpenSourceFile={onOpenSourceFile}
              getIcon={resolveHistoryIcon}
              getDeleteSummary={resolveDeleteSummary}
            >
              <TooltipTrigger asChild>
                <Button
                  variant="ghost2"
                  size="icon"
                  aria-label="Chat history"
                  onClick={() => {
                    void onLoadHistory?.();
                  }}
                >
                  <History className="tw-size-4" />
                </Button>
              </TooltipTrigger>
            </ChatHistoryPopover>
            <TooltipContent>Chat history</TooltipContent>
          </Tooltip>
        )}
        {/* Chats with New chat in the top bar still need More actions for Rename and Shut down.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1154 */}
        {(onNewChat || onShutDownChat) && (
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
              {/* The new Copilot home's menu sets the chat's archive and shut-down actions apart, as its design draws.
                  https://github.com/Brevilabs/obsidian-copilot-private/issues/1136 */}
              {onShutDownChat && <DropdownMenuSeparator className="tw-mx-1.5" />}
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
              {onShutDownChat && (
                <DropdownMenuItem onSelect={onShutDownChat}>
                  <Power />
                  Shut down
                </DropdownMenuItem>
              )}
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
