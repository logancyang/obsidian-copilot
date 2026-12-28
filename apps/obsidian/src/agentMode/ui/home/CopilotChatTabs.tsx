import {
  ChatAvatar,
  ChatIdentityCard,
  type RecentChatCardTeammate,
} from "@/agentMode/ui/RecentChatCard";
import type { SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import { TruncatedText } from "@/components/TruncatedText";
import { AttentionDot } from "@/components/ui/AttentionDot";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { computeVisibleTabIndices } from "@/components/ui/tabOverflow";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Loader2, MoreHorizontal, Plus, X } from "lucide-react";
import React from "react";

export interface CopilotChatTabItem {
  key: string;
  title: string;
  status: SessionStatus;
  active: boolean;
  backendId?: string;
  teammate?: RecentChatCardTeammate;
}

export interface CopilotChatTabsProps {
  tabs: readonly CopilotChatTabItem[];
  onSelect: (key: string) => void;
  onClose: (key: string) => void;
  onRename: (key: string, title: string) => void;
  onNewChat?: () => void;
  leading?: React.ReactNode;
}

const TAB_GAP_PX = 4;
const TAB_WIDTH_PX = 128;
const PLUS_BUTTON_PX = 28 + TAB_GAP_PX;
const OVERFLOW_BUTTON_PX = 28;

const needsYou = (tab: CopilotChatTabItem) => tab.status === "waiting" || tab.status === "unread";

export function CopilotChatTabs({
  tabs,
  onSelect,
  onClose,
  onRename,
  onNewChat,
  leading,
}: CopilotChatTabsProps): React.ReactElement | null {
  const [renamingKey, setRenamingKey] = React.useState<string | null>(null);
  const stripRef = React.useRef<HTMLDivElement | null>(null);
  const [stripWidth, setStripWidth] = React.useState(0);
  const shown = tabs.length > 0 || onNewChat !== undefined;

  React.useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const measure = () => {
      const nextWidth = strip.clientWidth;
      setStripWidth((currentWidth) => (currentWidth === nextWidth ? currentWidth : nextWidth));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(strip);
    return () => ro.disconnect();
  }, [shown]);

  const { visibleTabs, overflowTabs } = React.useMemo(() => {
    const visibleIndices = computeVisibleTabIndices({
      widths: tabs.map(() => TAB_WIDTH_PX),
      selectedIndex: tabs.findIndex((tab) => tab.active),
      available: stripWidth - (onNewChat ? PLUS_BUTTON_PX : 0),
      gap: TAB_GAP_PX,
      overflowWidth: OVERFLOW_BUTTON_PX,
    });
    return {
      visibleTabs: visibleIndices.map((i) => tabs[i]),
      overflowTabs: tabs.filter((_, i) => !visibleIndices.includes(i)),
    };
  }, [tabs, stripWidth, onNewChat]);

  if (!shown) return null;

  return (
    <div className="tw-flex tw-w-full tw-shrink-0 tw-items-stretch">
      {leading && <div className="tw-flex tw-shrink-0 tw-items-center tw-pl-2">{leading}</div>}
      <div
        ref={stripRef}
        className="tw-relative tw-flex tw-min-w-0 tw-flex-1 tw-items-stretch tw-gap-1 tw-overflow-hidden tw-px-2"
      >
        <div role="tablist" className="tw-flex tw-min-w-0 tw-items-stretch tw-gap-1">
          {visibleTabs.map((tab) =>
            renamingKey === tab.key ? (
              <RenameInput
                key={tab.key}
                initialValue={tab.title}
                onSubmit={(title) => {
                  onRename(tab.key, title);
                  setRenamingKey(null);
                }}
                onCancel={() => setRenamingKey(null)}
              />
            ) : (
              <ChatTab
                key={tab.key}
                tab={tab}
                onActivate={() => onSelect(tab.key)}
                onClose={() => onClose(tab.key)}
                onStartRename={() => setRenamingKey(tab.key)}
              />
            )
          )}
        </div>
        {overflowTabs.length > 0 && (
          <OverflowMenu tabs={overflowTabs} onActivate={onSelect} onClose={onClose} />
        )}
        {onNewChat && (
          <Button
            variant="ghost2"
            size="icon"
            onClick={onNewChat}
            aria-label="New chat"
            className="tw-my-1 tw-shrink-0"
          >
            <Plus className="tw-size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

interface ChatTabProps {
  tab: CopilotChatTabItem;
  onActivate: () => void;
  onClose: () => void;
  onStartRename: () => void;
}

function ChatTab({ tab, onActivate, onClose, onStartRename }: ChatTabProps): React.ReactElement {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const tabElement = (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
      <TabTrigger teammate={tab.teammate}>
        <div
          role="tab"
          aria-selected={tab.active}
          tabIndex={0}
          onPointerDown={(e) => {
            if (e.button !== 2) e.preventDefault();
          }}
          onClick={onActivate}
          onAuxClick={(e) => {
            if (e.button === 1) onClose();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onActivate();
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenuOpen(true);
          }}
          className={cn(
            "tw-group tw-flex tw-h-7 tw-w-32 tw-min-w-0 tw-shrink-0 tw-cursor-pointer tw-items-center tw-gap-1.5",
            "tw-my-1 tw-rounded-sm tw-px-2 tw-text-xs tw-transition-colors",
            "focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-ring",
            tab.active
              ? "tw-border-interactive-accent tw-text-normal tw-bg-interactive-accent/10"
              : "tw-border-transparent tw-text-faint hover:tw-bg-modifier-hover hover:tw-text-normal"
          )}
        >
          <TabIcon tab={tab} onCloseOnHover={onClose} />
          {tab.teammate ? (
            <span className="tw-min-w-0 tw-flex-1 tw-truncate">{tab.title}</span>
          ) : (
            <TruncatedText
              className="tw-min-w-0 tw-flex-1 !tw-text-current"
              tooltipContent={tab.title}
            >
              {tab.title}
            </TruncatedText>
          )}
        </div>
      </TabTrigger>
      <DropdownMenuContent align="start" className="tw-w-32">
        <DropdownMenuItem onSelect={onStartRename}>Rename</DropdownMenuItem>
        <DropdownMenuItem onSelect={onClose}>Close</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  if (!tab.teammate) return tabElement;
  return (
    <Tooltip>
      {tabElement}
      <ChatIdentityCard
        item={{ backendId: tab.backendId }}
        teammate={tab.teammate}
        chatTitle={tab.title}
      />
    </Tooltip>
  );
}

interface TabTriggerProps {
  teammate: RecentChatCardTeammate | undefined;
  children: React.ReactElement;
}

function TabTrigger({ teammate, children }: TabTriggerProps): React.ReactElement {
  return teammate ? (
    <TooltipTrigger asChild>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
    </TooltipTrigger>
  ) : (
    <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
  );
}

interface RenameInputProps {
  initialValue: string;
  onSubmit: (title: string) => void;
  onCancel: () => void;
}

function RenameInput({ initialValue, onSubmit, onCancel }: RenameInputProps): React.ReactElement {
  const [draft, setDraft] = React.useState(initialValue);
  const cancelledRef = React.useRef(false);
  // A blank name would leave the tab and its chat with no title, so it keeps the old one, as the Rename dialog does.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1162
  const submit = () => (draft.trim() ? onSubmit(draft.trim()) : onCancel());
  return (
    <Input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (!cancelledRef.current) submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        } else if (e.key === "Escape") {
          e.preventDefault();
          cancelledRef.current = true;
          onCancel();
        }
      }}
      className="tw-my-1 tw-h-6 tw-w-32 tw-text-xs"
    />
  );
}

interface TabIconProps {
  tab: CopilotChatTabItem;
  large?: boolean;
  onCloseOnHover?: () => void;
}

function TabIcon({ tab, large = false, onCloseOnHover }: TabIconProps): React.ReactElement {
  const hideOnHover = onCloseOnHover && "group-hover:tw-hidden";
  const size = large && tab.teammate ? "tw-size-5" : "tw-size-4";
  return (
    <span className={cn("tw-relative tw-flex tw-shrink-0 tw-items-center tw-justify-center", size)}>
      {tab.status === "running" ? (
        <Loader2 className={cn("tw-size-4 tw-animate-spin tw-text-loading", hideOnHover)} />
      ) : (
        <ChatAvatar
          item={{ backendId: tab.backendId }}
          teammate={tab.teammate}
          className={cn(size, hideOnHover)}
          tileClassName="tw-bg-transparent"
          iconClassName="tw-size-4"
        />
      )}
      {onCloseOnHover && (
        <Button
          variant="ghost2"
          size="icon"
          aria-label="Close tab"
          onClick={(e) => {
            e.stopPropagation();
            onCloseOnHover();
          }}
          className="tw-hidden tw-size-5 tw-cursor-pointer tw-rounded-sm tw-p-0 group-hover:tw-flex"
        >
          <X className="tw-size-4" />
        </Button>
      )}
      {needsYou(tab) && (
        <AttentionDot
          className={cn(
            "tw-absolute -tw-right-0.5 -tw-top-0.5 tw-ring-1 tw-ring-[var(--background-primary)]",
            hideOnHover
          )}
        />
      )}
    </span>
  );
}

interface OverflowMenuProps {
  tabs: readonly CopilotChatTabItem[];
  onActivate: (key: string) => void;
  onClose: (key: string) => void;
}

function OverflowMenu({ tabs, onActivate, onClose }: OverflowMenuProps): React.ReactElement {
  const [open, setOpen] = React.useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost2"
          size="icon"
          className="tw-relative tw-my-1 tw-shrink-0"
          aria-label={`Show ${tabs.length} more chat${tabs.length === 1 ? "" : "s"}`}
        >
          <MoreHorizontal className="tw-size-4" />
          {tabs.some(needsYou) && (
            <AttentionDot className="tw-absolute tw-right-1 tw-top-1 tw-ring-1 tw-ring-[var(--background-primary)]" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="tw-w-64">
        {tabs.map((tab) => (
          <div
            key={tab.key}
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              onActivate(tab.key);
              setOpen(false);
            }}
            className={cn(
              "tw-group tw-flex tw-cursor-pointer tw-select-none tw-items-center tw-gap-2 tw-rounded-sm tw-px-2 tw-py-1.5 tw-text-sm tw-outline-none tw-transition-colors hover:tw-bg-modifier-hover hover:tw-text-normal",
              tab.active && "tw-bg-interactive-accent/10"
            )}
          >
            <TabIcon tab={tab} large />
            <TruncatedText
              className="tw-min-w-0 tw-flex-1 !tw-text-current"
              tooltipContent={tab.title}
            >
              {tab.title}
            </TruncatedText>
            <Button
              variant="ghost2"
              size="icon"
              aria-label="Close tab"
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.key);
              }}
              className="tw-size-5 tw-shrink-0 tw-cursor-pointer tw-rounded-sm tw-p-0"
            >
              <X className="tw-size-4" />
            </Button>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
