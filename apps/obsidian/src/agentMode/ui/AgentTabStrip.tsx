import { backendRegistry } from "@/agentMode/backends/registry";
import { tabDot } from "@/agents/agentMode/tabDot";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import { AgentFace } from "@/agents/ui/AgentFace";
import { AgentIdentityCard } from "@/agents/ui/AgentIdentityCard";
import { countUnreadChats } from "@/agentMode/ui/RecentChatCard";
import { TruncatedText } from "@/components/TruncatedText";
import { AttentionDot } from "@/components/ui/AttentionDot";
import { computeVisibleTabIndices } from "@/components/ui/tabOverflow";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { logError } from "@/logger";
import type { AgentSession, AgentSessionStatus } from "@/agentMode/session/AgentSession";
import type {
  AgentSessionManager,
  ChatTab,
  WaitingChatTab,
} from "@/agentMode/session/AgentSessionManager";
import type { BackendDescriptor } from "@/agentMode/session/types";
import { Loader2, MoreHorizontal, Plus, X } from "lucide-react";
import React from "react";

interface Props {
  manager: AgentSessionManager;
  agents?: readonly CustomAgent[];
  onTabClick?: () => void;
}

const NO_AGENTS: readonly CustomAgent[] = Object.freeze([]);

export function CornerChatDot(): React.ReactElement {
  return (
    <AttentionDot className="tw-absolute tw-right-1 tw-top-1 tw-ring-1 tw-ring-[var(--background-primary)]" />
  );
}

const TAB_GAP_PX = 4;
const TAB_WIDTH_PX = 128;
const PLUS_BUTTON_PX = 28 + TAB_GAP_PX;
const OVERFLOW_BUTTON_PX = 28;

interface TabDisplay {
  status: AgentSessionStatus;
  label: string | null;
  dot: boolean;
  descriptor: BackendDescriptor | undefined;
  agent: CustomAgent | undefined;
  displayLabel: string;
}

function useSessionDisplay(
  session: AgentSession,
  agents: readonly CustomAgent[],
  active: boolean
): TabDisplay {
  const [, setTick] = React.useState(0);
  const dot = tabDot(session, active);
  const dotRef = React.useRef(dot);
  dotRef.current = dot;
  React.useEffect(
    () =>
      session.subscribe({
        onMessagesChanged: () => {
          if (tabDot(session, active) !== dotRef.current) setTick((v) => v + 1);
        },
        onStatusChanged: () => setTick((v) => v + 1),
        onLabelChanged: () => setTick((v) => v + 1),
        onNeedsAttentionChanged: () => setTick((v) => v + 1),
      }),
    [session, active]
  );
  const label = session.getLabel();
  const descriptor = backendRegistry[session.backendId] as BackendDescriptor | undefined;
  return {
    status: session.getStatus(),
    label,
    dot,
    descriptor,
    agent: agents.find((agent) => agent.slug === session.agentSlug),
    displayLabel: label ?? descriptor?.displayName ?? "Chat",
  };
}

function waitingTabDisplay(
  tab: WaitingChatTab,
  opening: boolean,
  agents: readonly CustomAgent[]
): TabDisplay {
  const descriptor = backendRegistry[tab.backendId] as BackendDescriptor | undefined;
  return {
    status: opening ? "running" : "idle",
    label: tab.label,
    dot: false,
    descriptor,
    agent: agents.find((agent) => agent.slug === tab.agentSlug),
    displayLabel: tab.label ?? descriptor?.displayName ?? "Chat",
  };
}

interface TabDisplayOfProps {
  tab: ChatTab;
  agents: readonly CustomAgent[];
  isActive: boolean;
  children: (display: TabDisplay) => React.ReactElement;
}

const SessionDisplayOf: React.FC<Omit<TabDisplayOfProps, "tab"> & { session: AgentSession }> = ({
  session,
  agents,
  isActive,
  children,
}) => children(useSessionDisplay(session, agents, isActive));

const TabDisplayOf: React.FC<TabDisplayOfProps> = ({ tab, agents, isActive, children }) =>
  tab.kind === "chat" ? (
    <SessionDisplayOf session={tab.session} agents={agents} isActive={isActive}>
      {children}
    </SessionDisplayOf>
  ) : (
    children(waitingTabDisplay(tab.tab, tab.opening, agents))
  );

const liveSessionsOf = (tabs: readonly ChatTab[]): AgentSession[] =>
  tabs.flatMap((tab) => (tab.kind === "chat" ? [tab.session] : []));

// A dotted chat moved into the "…" menu would go unseen, so the menu's button carries a dot while any of them has one.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/948
function overflowDotOf(sessions: readonly AgentSession[]): boolean {
  return sessions.some((session) => tabDot(session));
}

export function useAnyChatDot(sessions: readonly AgentSession[]): boolean {
  const [, setTick] = React.useState(0);
  const dot = overflowDotOf(sessions);
  const dotRef = React.useRef(dot);
  dotRef.current = dot;
  React.useEffect(() => {
    const check = () => {
      if (overflowDotOf(sessions) !== dotRef.current) setTick((v) => v + 1);
    };
    const unsubscribes = sessions.map((session) =>
      session.subscribe({
        onMessagesChanged: check,
        onStatusChanged: check,
        onNeedsAttentionChanged: check,
      })
    );
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [sessions]);
  return dot;
}

export function useNavigatorDot(manager: AgentSessionManager, navigatorEnabled: boolean): boolean {
  const liveDot = useAnyChatDot(manager.getSessions());
  const subscribe = React.useCallback(
    (listener: () => void) => manager.subscribe(listener),
    [manager]
  );
  const getHistoryRevision = React.useCallback(() => manager.getHistoryRevision(), [manager]);
  const historyRevision = React.useSyncExternalStore(subscribe, getHistoryRevision);
  const [hasUnreadChat, setHasUnreadChat] = React.useState(false);

  React.useEffect(() => {
    let current = true;
    manager.getChatHistoryItems().then(
      (items) => {
        if (current) setHasUnreadChat(countUnreadChats(items) > 0);
      },
      (error) => logError("[AgentMode] loading unread chats for the Navigator dot failed", error)
    );
    return () => {
      current = false;
    };
  }, [manager, historyRevision]);

  // After a restart the bell's unread chats have no open tab to dot, so a Supporter's button lights for them as well;
  // without the Navigator there is no bell, so the dot keeps to open tabs.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1062
  return liveDot || (navigatorEnabled && hasUnreadChat);
}

export const AgentTabStrip: React.FC<Props> = ({ manager, agents = NO_AGENTS, onTabClick }) => {
  const [, setTick] = React.useState(0);
  React.useEffect(() => manager.subscribe(() => setTick((v) => v + 1)), [manager]);

  const tabs = manager.getTabsForScope(manager.getActiveProjectId());
  const sessionCount = tabs.length;
  const activeId = manager.getActiveSession()?.internalId ?? null;
  const isCreating = manager.getIsStarting();
  const [renamingId, setRenamingId] = React.useState<string | null>(null);

  const stripRef = React.useRef<HTMLDivElement | null>(null);
  const [stripWidth, setStripWidth] = React.useState(0);

  React.useLayoutEffect(() => {
    if (sessionCount === 0) return;
    const strip = stripRef.current;
    if (!strip) return;

    const measure = () => {
      const nextWidth = strip.clientWidth;
      setStripWidth((currentWidth) => (currentWidth === nextWidth ? currentWidth : nextWidth));
    };

    measure();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(strip);
    return () => ro.disconnect();
  }, [sessionCount]);

  const { visibleTabs, overflowTabs } = React.useMemo(() => {
    const visibleIndices = computeVisibleTabIndices({
      widths: tabs.map(() => TAB_WIDTH_PX),
      selectedIndex: tabs.findIndex((tab) => tab.id === activeId),
      available: stripWidth - PLUS_BUTTON_PX,
      gap: TAB_GAP_PX,
      overflowWidth: OVERFLOW_BUTTON_PX,
    });
    return {
      visibleTabs: visibleIndices.map((i) => tabs[i]),
      overflowTabs: tabs.filter((_, i) => !visibleIndices.includes(i)),
    };
  }, [tabs, stripWidth, activeId]);

  const handleNew = React.useCallback(() => {
    if (manager.getIsStarting()) return;
    manager.createSession().catch((e) => logError("[AgentMode] createSession failed", e));
  }, [manager]);

  const handleClose = React.useCallback(
    (id: string) => {
      manager.detachSessionFromTab(id);
    },
    [manager]
  );

  if (sessionCount === 0) return null;

  return (
    <div className="tw-flex tw-w-full tw-items-stretch">
      <div
        ref={stripRef}
        className="tw-relative tw-flex tw-min-w-0 tw-flex-1 tw-items-stretch tw-gap-1 tw-overflow-hidden tw-px-2"
      >
        <div role="tablist" className="tw-flex tw-min-w-0 tw-items-stretch tw-gap-1">
          {visibleTabs.map((tab) => (
            <TabDisplayOf key={tab.id} tab={tab} agents={agents} isActive={tab.id === activeId}>
              {(display) => (
                <SessionTab
                  display={display}
                  isActive={tab.id === activeId}
                  isRenaming={renamingId === tab.id}
                  onActivate={() => {
                    manager.setActiveSession(tab.id);
                    onTabClick?.();
                  }}
                  onClose={() => handleClose(tab.id)}
                  onStartRename={() => setRenamingId(tab.id)}
                  onSubmitRename={(label) => {
                    manager.renameSession(tab.id, label);
                    setRenamingId(null);
                  }}
                  onCancelRename={() => setRenamingId(null)}
                />
              )}
            </TabDisplayOf>
          ))}
        </div>
        {overflowTabs.length > 0 && (
          <OverflowMenu
            tabs={overflowTabs}
            agents={agents}
            activeId={activeId}
            onActivate={(id) => manager.setActiveSession(id)}
            onClose={handleClose}
          />
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost2"
              size="icon"
              onClick={handleNew}
              disabled={isCreating}
              aria-label="New chat"
              className="tw-my-1 tw-shrink-0"
            >
              <Plus className="tw-size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>New chat</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
};

interface TabProps {
  display: TabDisplay;
  isActive: boolean;
  isRenaming: boolean;
  onActivate: () => void;
  onClose: () => void;
  onStartRename: () => void;
  onSubmitRename: (label: string) => void;
  onCancelRename: () => void;
}

const SessionTab: React.FC<TabProps> = ({
  display,
  isActive,
  isRenaming,
  onActivate,
  onClose,
  onStartRename,
  onSubmitRename,
  onCancelRename,
}) => {
  const { status, label, dot, descriptor, agent, displayLabel } = display;

  const [menuOpen, setMenuOpen] = React.useState(false);

  if (isRenaming) {
    return (
      <RenameInput initialValue={label ?? ""} onSubmit={onSubmitRename} onCancel={onCancelRename} />
    );
  }

  const tab = (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
      <TabTrigger agent={agent}>
        <div
          role="tab"
          aria-selected={isActive}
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
            isActive
              ? "tw-border-interactive-accent tw-text-normal tw-bg-interactive-accent/10"
              : "tw-border-transparent tw-text-faint hover:tw-bg-modifier-hover hover:tw-text-normal"
          )}
        >
          <BrandIcon
            descriptor={descriptor}
            faceSrc={agent?.faceSrc}
            status={status}
            dot={dot}
            onCloseOnHover={onClose}
          />
          {agent ? (
            <span className="tw-min-w-0 tw-flex-1 tw-truncate">{displayLabel}</span>
          ) : (
            <TruncatedText
              className="tw-min-w-0 tw-flex-1 !tw-text-current"
              tooltipContent={displayLabel}
            >
              {displayLabel}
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
  if (!agent) return tab;
  // The tab's face is the only sign of who a teammate chat is with, so hovering it says who that is.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
  return (
    <Tooltip>
      {tab}
      <TooltipContent side="bottom" align="start" className="tw-w-64 tw-p-2.5">
        <AgentIdentityCard agent={agent} chatLabel={displayLabel} />
      </TooltipContent>
    </Tooltip>
  );
};

interface TabTriggerProps {
  agent: CustomAgent | undefined;
  children: React.ReactElement;
}

const TabTrigger: React.FC<TabTriggerProps> = ({ agent, children }) =>
  agent ? (
    <TooltipTrigger asChild>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
    </TooltipTrigger>
  ) : (
    <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
  );

interface RenameInputProps {
  initialValue: string;
  onSubmit: (label: string) => void;
  onCancel: () => void;
}

const RenameInput: React.FC<RenameInputProps> = ({ initialValue, onSubmit, onCancel }) => {
  const [draft, setDraft] = React.useState(initialValue);
  const cancelledRef = React.useRef(false);
  return (
    <Input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (cancelledRef.current) return;
        onSubmit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onSubmit(draft);
        } else if (e.key === "Escape") {
          e.preventDefault();
          cancelledRef.current = true;
          onCancel();
        }
      }}
      className="tw-my-1 tw-h-6 tw-w-32 tw-text-xs"
    />
  );
};

interface BrandIconProps {
  descriptor: BackendDescriptor | undefined;
  faceSrc?: string;
  faceSize?: "xs" | "s";
  status: AgentSessionStatus;
  dot: boolean;
  onCloseOnHover?: () => void;
}

const BrandIcon: React.FC<BrandIconProps> = ({
  descriptor,
  faceSrc,
  faceSize = "xs",
  status,
  dot,
  onCloseOnHover,
}) => {
  const Icon = descriptor?.Icon;
  const isInProgress = status === "running";

  return (
    <span
      className={cn(
        "tw-relative tw-flex tw-size-4 tw-shrink-0 tw-items-center tw-justify-center",
        faceSrc && faceSize === "s" && "tw-size-5"
      )}
    >
      {faceSrc ? (
        <AgentFace
          src={faceSrc}
          size={faceSize}
          running={isInProgress}
          className={cn(onCloseOnHover && "group-hover:tw-hidden")}
        />
      ) : isInProgress ? (
        <Loader2
          className={cn(
            "tw-size-4 tw-animate-spin tw-text-loading",
            onCloseOnHover && "group-hover:tw-hidden"
          )}
        />
      ) : Icon ? (
        <Icon className={cn("tw-size-4", onCloseOnHover && "group-hover:tw-hidden")} />
      ) : (
        <span
          className={cn(
            "tw-size-3 tw-rounded-full tw-bg-faint/40",
            onCloseOnHover && "group-hover:tw-hidden"
          )}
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
      {dot && (
        <AttentionDot
          className={cn(
            "tw-absolute -tw-right-0.5 -tw-top-0.5 tw-ring-1 tw-ring-[var(--background-primary)]",
            onCloseOnHover && "group-hover:tw-hidden"
          )}
        />
      )}
    </span>
  );
};

interface OverflowMenuProps {
  tabs: readonly ChatTab[];
  agents: readonly CustomAgent[];
  activeId: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
}

const OverflowMenu: React.FC<OverflowMenuProps> = ({
  tabs,
  agents,
  activeId,
  onActivate,
  onClose,
}) => {
  const [open, setOpen] = React.useState(false);
  const sessions = React.useMemo(() => liveSessionsOf(tabs), [tabs]);
  const dot = useAnyChatDot(sessions);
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
          {dot && <CornerChatDot />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="tw-w-64">
        {tabs.map((tab) => (
          <TabDisplayOf key={tab.id} tab={tab} agents={agents} isActive={tab.id === activeId}>
            {(display) => (
              <OverflowRow
                display={display}
                isActive={tab.id === activeId}
                onActivate={() => {
                  onActivate(tab.id);
                  setOpen(false);
                }}
                onClose={() => onClose(tab.id)}
              />
            )}
          </TabDisplayOf>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface OverflowRowProps {
  display: TabDisplay;
  isActive: boolean;
  onActivate: () => void;
  onClose: () => void;
}

const OverflowRow: React.FC<OverflowRowProps> = ({ display, isActive, onActivate, onClose }) => {
  const { status, dot, descriptor, agent, displayLabel } = display;

  return (
    <div
      role="menuitem"
      tabIndex={-1}
      onClick={onActivate}
      className={cn(
        "tw-group tw-flex tw-cursor-pointer tw-select-none tw-items-center tw-gap-2 tw-rounded-sm tw-px-2 tw-py-1.5 tw-text-sm tw-outline-none tw-transition-colors hover:tw-bg-modifier-hover hover:tw-text-normal",
        isActive && "tw-bg-interactive-accent/10"
      )}
    >
      <BrandIcon
        descriptor={descriptor}
        faceSrc={agent?.faceSrc}
        faceSize="s"
        status={status}
        dot={dot}
      />
      <TruncatedText
        className="tw-min-w-0 tw-flex-1 !tw-text-current"
        tooltipContent={displayLabel}
      >
        {displayLabel}
      </TruncatedText>
      <Button
        variant="ghost2"
        size="icon"
        aria-label="Close tab"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="tw-size-5 tw-shrink-0 tw-cursor-pointer tw-rounded-sm tw-p-0"
      >
        <X className="tw-size-4" />
      </Button>
    </div>
  );
};
