import { backendRegistry } from "@/agentMode/backends/registry";
import { ChatBookmarkMenuItem } from "@/agentMode/ui/ChatBookmarkMenuItem";
import type { ChatBookmarkState } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { RenameChatModal } from "@/agentMode/ui/RenameChatModal";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useApp } from "@/context";
import { describeChatDelete, describeChatsDelete } from "@/lib/chatDeleteText";
import { cn } from "@/lib/utils";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import {
  Archive,
  FileText,
  Link,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Power,
  SquarePen,
  Trash2,
} from "lucide-react";
import React, { forwardRef, useCallback, useState } from "react";

// A selected row must read differently from the open chat's row, which already carries the accent tint.
// https://github.com/logancyang/obsidian-copilot/issues/3553
export const SELECTED_CHAT_ROW_CLASS = cn(
  "tw-bg-interactive-accent-hsl/20 tw-ring-1 tw-ring-inset tw-ring-ring hover:tw-bg-interactive-accent-hsl/20"
);

export function isPinned(item: ChatHistoryItem): boolean {
  return item.pinnedAt !== undefined;
}

export interface RecentChatActions {
  onUpdateTitle: (id: string, newTitle: string) => Promise<void>;
  onCopyChatLink: (id: string) => Promise<void>;
  getChatBookmarkState: (id: string) => Promise<ChatBookmarkState>;
  onSetChatBookmarked: (id: string, title: string, bookmarked: boolean) => Promise<void>;
  onDeleteChat: (id: string) => Promise<void>;
  onOpenSourceFile: (id: string) => void;
  onCloseSession?: (id: string) => Promise<void>;
  onSetChatPinned: (id: string, pinned: boolean, pinnedAt?: number) => Promise<void>;
  onSetChatArchived: (id: string, archived: boolean) => Promise<void>;
  onDeleteChats: (ids: readonly string[]) => Promise<void>;
  onArchiveChats: (ids: readonly string[]) => Promise<void>;
}

interface RowActionButtonProps extends React.ComponentPropsWithoutRef<typeof Button> {
  label: string;
}

export const RowActionButton = forwardRef<HTMLButtonElement, RowActionButtonProps>(
  function RowActionButton({ label, onClick, className, ...props }, ref) {
    return (
      <Button
        ref={ref}
        size="sm"
        variant="ghost"
        className={cn("tw-size-5 tw-p-0", className)}
        aria-label={label}
        {...props}
        onClick={(event) => {
          event.stopPropagation();
          onClick?.(event);
        }}
      />
    );
  }
);

interface RecentChatMenuProps {
  item: ChatHistoryItem;
  isNoteBacked: boolean;
  isSessionOpen: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: RecentChatActions;
  selectedItems?: readonly ChatHistoryItem[];
  home?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
  onDialogClose?: () => void;
}

// The new home's menu follows its design board: Obsidian's menu shadow, compact rows and an inset divider.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
const HOME_MENU_CLASS =
  "tw-max-h-[var(--radix-dropdown-menu-content-available-height)] tw-overflow-y-auto tw-w-[200px] tw-shadow-[shadow:var(--menu-shadow)]";
const HOME_MENU_ITEM_CLASS =
  "tw-h-8 tw-rounded-[6px] tw-py-0 tw-text-ui-small tw-text-muted [&>svg]:tw-mx-[2.5px] [&>svg]:tw-size-[15px]";
export const HOME_ROW_BUTTON_CLASS =
  "tw-rounded-sm tw-text-muted hover:tw-bg-modifier-hover hover:tw-text-normal data-[state=open]:tw-bg-modifier-hover data-[state=open]:tw-text-normal";
// A row's buttons hide without leaving the tab order, so Shift+Tab from the next row reaches them as Tab does.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
export const HOME_ROW_ACTIONS_AT_REST_CLASS =
  "tw-pointer-events-none tw-opacity-0 group-focus-within:tw-pointer-events-auto group-focus-within:tw-opacity-100 group-hover:tw-pointer-events-auto group-hover:tw-opacity-100";

// A click that makes Copilot Chat the active pane moves the cursor into its input just after the menu opens, which would close it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
function keepOpenOnFocusMove(event: Event): void {
  event.preventDefault();
}

function agentOf(item: ChatHistoryItem) {
  return item.backendId ? backendRegistry[item.backendId] : undefined;
}

export function confirmStopAndArchive(app: ReturnType<typeof useApp>): Promise<boolean> {
  return new Promise((resolve) => {
    new ConfirmModal(
      app,
      () => resolve(true),
      "This chat has a running task. Do you want to stop it and archive the chat?",
      "Archive chat?",
      "Stop and archive",
      "Cancel",
      () => resolve(false)
    ).open();
  });
}

interface SelectedChatsMenuItemsProps {
  items: readonly ChatHistoryItem[];
  home: boolean;
  itemClass: string | undefined;
  onDeleteChats: (ids: readonly string[]) => Promise<void>;
  onArchiveChats: (ids: readonly string[]) => Promise<void>;
  onDialogClose: (() => void) | undefined;
}

function SelectedChatsMenuItems({
  items,
  home,
  itemClass,
  onDeleteChats,
  onArchiveChats,
  onDialogClose,
}: SelectedChatsMenuItemsProps): React.ReactElement {
  const app = useApp();
  const ids = items.map((item) => item.id);
  const count = `${items.length} chats`;
  // The new home lists archived chats under Archive; today's layout opens them from View archived.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const archivedPlace = home ? "Archive" : "View archived";
  return (
    <>
      <DropdownMenuItem
        className={itemClass}
        onSelect={() =>
          new ConfirmModal(
            app,
            () => onArchiveChats(ids),
            `Archive ${count}? Any running tasks in these chats will stop. You can find them under ${archivedPlace}.`,
            `Archive ${count}`,
            "Archive",
            "Cancel",
            onDialogClose
          ).open()
        }
      >
        <Archive />
        Archive {count}
      </DropdownMenuItem>
      <DropdownMenuItem
        className={cn(itemClass, "tw-text-error focus:tw-text-error")}
        onSelect={() =>
          new ConfirmModal(
            app,
            () => onDeleteChats(ids),
            describeChatsDelete(items.map(agentOf)),
            `Delete ${count}`,
            "Delete",
            "Cancel",
            onDialogClose
          ).open()
        }
      >
        <Trash2 />
        Delete {count}
      </DropdownMenuItem>
    </>
  );
}

export function RecentChatMenu({
  item,
  isNoteBacked,
  isSessionOpen,
  open,
  onOpenChange,
  selectedItems,
  home = false,
  onCloseAutoFocus,
  onDialogClose,
  actions: {
    onUpdateTitle,
    onCopyChatLink,
    getChatBookmarkState,
    onSetChatBookmarked,
    onDeleteChat,
    onOpenSourceFile,
    onCloseSession,
    onSetChatPinned,
    onSetChatArchived,
    onDeleteChats,
    onArchiveChats,
  },
}: RecentChatMenuProps): React.ReactElement {
  const app = useApp();
  const pinned = isPinned(item);
  const itemClass = home ? HOME_MENU_ITEM_CLASS : undefined;
  const readBookmarkState = useCallback(
    () => getChatBookmarkState(item.id),
    [getChatBookmarkState, item.id]
  );
  const [rowBody, setRowBody] = useState<HTMLElement | null>(null);
  const [homeRoot, setHomeRoot] = useState<HTMLElement | null>(null);
  const trackRowBody = useCallback((node: HTMLButtonElement | null) => {
    setRowBody(node?.ownerDocument.body ?? null);
    setHomeRoot(node?.closest<HTMLElement>("[data-copilot-home]") ?? null);
  }, []);
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenuTrigger asChild>
        <RowActionButton
          label="More actions"
          ref={trackRowBody}
          className={home ? HOME_ROW_BUTTON_CLASS : undefined}
        >
          <MoreHorizontal className={home ? "tw-size-3.5" : "tw-size-4"} />
        </RowActionButton>
      </DropdownMenuTrigger>
      {/* The menu renders in the row's own window, and React events bubble out of the portal to the row, which would open the chat.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/693 */}
      {/* Closing hides More actions with the row's hover actions, so a menu still fading out would lose its anchor and jump to the window corner.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/802 */}
      {open && (
        <DropdownMenuContent
          align="end"
          container={rowBody}
          className={home ? HOME_MENU_CLASS : undefined}
          // A pane split top and bottom leaves little room, so the home's menu stays inside Copilot Chat and scrolls.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
          collisionBoundary={home ? homeRoot : undefined}
          collisionPadding={home ? 8 : undefined}
          sideOffset={home ? 9 : undefined}
          alignOffset={home ? -2 : undefined}
          onFocusOutside={home ? keepOpenOnFocusMove : undefined}
          onCloseAutoFocus={onCloseAutoFocus}
          onClick={(event) => event.stopPropagation()}
        >
          {/* A row inside a multi-chat selection offers only what applies to every selected chat at once.
              https://github.com/logancyang/obsidian-copilot/issues/3553 */}
          {selectedItems && selectedItems.length > 1 ? (
            <SelectedChatsMenuItems
              items={selectedItems}
              home={home}
              itemClass={itemClass}
              onDeleteChats={onDeleteChats}
              onArchiveChats={onArchiveChats}
              onDialogClose={onDialogClose}
            />
          ) : (
            <>
              <DropdownMenuItem
                className={itemClass}
                onSelect={() => safeAsyncHandler(onSetChatPinned)(item.id, !pinned)}
              >
                {pinned ? <PinOff /> : <Pin />}
                {pinned ? "Unpin chat" : "Pin chat"}
              </DropdownMenuItem>
              {isNoteBacked && (
                <DropdownMenuItem className={itemClass} onSelect={() => onOpenSourceFile(item.id)}>
                  <FileText />
                  Open chat note
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className={itemClass}
                onSelect={() =>
                  new RenameChatModal(
                    app,
                    item.title,
                    (title) => onUpdateTitle(item.id, title),
                    onDialogClose
                  ).open()
                }
              >
                {home ? <SquarePen /> : <Pencil />}
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                className={itemClass}
                onSelect={() => safeAsyncHandler(onCopyChatLink)(item.id)}
              >
                <Link />
                Copy chat link
              </DropdownMenuItem>
              <ChatBookmarkMenuItem
                className={itemClass}
                getBookmarkState={readBookmarkState}
                onSetBookmarked={(bookmarked) =>
                  safeAsyncHandler(onSetChatBookmarked)(item.id, item.title, bookmarked)
                }
              />
              <DropdownMenuSeparator className={cn(home && "tw-mx-1.5")} />
              <DropdownMenuItem
                className={itemClass}
                onSelect={() => safeAsyncHandler(onSetChatArchived)(item.id, true)}
              >
                <Archive />
                Archive chat
              </DropdownMenuItem>
              {isSessionOpen && onCloseSession && (
                <DropdownMenuItem
                  className={itemClass}
                  onSelect={() => safeAsyncHandler(onCloseSession)(item.id)}
                >
                  <Power />
                  Shut down
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className={cn(itemClass, "tw-text-error focus:tw-text-error")}
                onSelect={() =>
                  new ConfirmModal(
                    app,
                    () => onDeleteChat(item.id),
                    describeChatDelete(agentOf(item)),
                    "Delete chat",
                    "Delete",
                    "Cancel",
                    onDialogClose
                  ).open()
                }
              >
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}
