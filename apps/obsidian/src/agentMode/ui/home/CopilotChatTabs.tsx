import { ChatAvatar, type RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { SessionStatusIcon, type SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Plus, X } from "lucide-react";
import React, { useEffect, useRef } from "react";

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
  onNewChat?: () => void;
}

export function CopilotChatTabs({
  tabs,
  onSelect,
  onClose,
  onNewChat,
}: CopilotChatTabsProps): React.ReactElement | null {
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const activeKey = tabs.find((tab) => tab.active)?.key;
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeKey]);
  if (tabs.length === 0 && !onNewChat) return null;
  return (
    <div className="tw-flex tw-h-[34px] tw-shrink-0 tw-items-center tw-gap-1 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-px-2">
      <div
        role="tablist"
        className="tw-flex tw-h-full tw-min-w-0 tw-flex-1 tw-items-center tw-gap-1 tw-overflow-x-auto"
      >
        {tabs.map((tab) => (
          <div
            key={tab.key}
            className={cn(
              "tw-group tw-flex tw-h-[26px] tw-min-w-[88px] tw-max-w-[180px] tw-flex-1 tw-items-center tw-rounded-[6px]",
              tab.active
                ? "tw-bg-modifier-hover tw-text-normal"
                : "tw-text-muted hover:tw-bg-modifier-hover hover:tw-text-normal"
            )}
            onAuxClick={(event) => {
              if (event.button === 1) onClose(tab.key);
            }}
          >
            <Button
              ref={tab.active ? activeTabRef : undefined}
              variant="ghost2"
              role="tab"
              aria-selected={tab.active}
              onClick={() => onSelect(tab.key)}
              className="tw-h-full tw-min-w-0 tw-flex-1 tw-justify-start tw-gap-1.5 tw-rounded-[6px] tw-py-0 tw-pl-2 tw-pr-0.5 tw-text-ui-smaller tw-font-normal tw-text-current tw-shadow-none hover:tw-text-current focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring"
            >
              {tab.status === "idle" ? (
                <ChatAvatar
                  item={{ backendId: tab.backendId }}
                  teammate={tab.teammate}
                  className="tw-size-3.5"
                  tileClassName="tw-rounded-sm tw-bg-transparent"
                  iconClassName="tw-size-3.5"
                />
              ) : (
                <SessionStatusIcon status={tab.status} />
              )}
              <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-left" title={tab.title}>
                {tab.title}
              </span>
            </Button>
            <Button
              variant="ghost2"
              size="icon"
              aria-label="Close tab"
              onClick={() => onClose(tab.key)}
              className={cn(
                "tw-mr-0.5 tw-size-5 tw-shrink-0 tw-rounded-sm tw-p-0 tw-text-muted tw-shadow-none hover:tw-text-normal focus-visible:tw-opacity-100 focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring",
                !tab.active && "tw-opacity-0 group-hover:tw-opacity-100"
              )}
            >
              <X className="tw-size-3.5" />
            </Button>
          </div>
        ))}
      </div>
      {onNewChat && (
        <Button
          variant="ghost2"
          size="icon"
          aria-label="New chat"
          onClick={onNewChat}
          className="tw-size-6 tw-shrink-0 tw-shadow-none"
        >
          <Plus className="tw-size-4" />
        </Button>
      )}
    </div>
  );
}
