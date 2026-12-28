import { CHAT_HEADER_CLASS } from "@/agentMode/ui/AgentChatHeader";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, List } from "lucide-react";
import React from "react";

interface AllChatsLinkProps {
  buttonRef: React.Ref<HTMLButtonElement>;
  onClick: () => void;
  short?: boolean;
}

export function AllChatsLink({
  buttonRef,
  onClick,
  short = false,
}: AllChatsLinkProps): React.ReactElement {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      className={cn(
        "clickable-icon tw-flex tw-h-[38px] tw-w-auto tw-items-center tw-gap-2 tw-self-start tw-rounded-[8px] tw-bg-transparent tw-px-2 tw-py-0 tw-text-ui-medium tw-font-medium tw-text-muted !tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring",
        short && "tw-h-8 tw-text-sm"
      )}
    >
      <List aria-hidden="true" className="tw-size-4 tw-shrink-0" />
      All chats
      <ChevronRight aria-hidden="true" className="tw-size-3.5 tw-shrink-0" />
    </button>
  );
}

interface CopilotHomePageHeaderProps {
  title: string;
  backRef: React.Ref<HTMLButtonElement>;
  onBack: () => void;
  leading?: React.ReactNode;
}

export function CopilotHomePageHeader({
  title,
  backRef,
  onBack,
  leading,
}: CopilotHomePageHeaderProps): React.ReactElement {
  return (
    <div className={cn(CHAT_HEADER_CLASS, "tw-gap-1.5")}>
      {leading}
      <Button
        ref={backRef}
        variant="ghost2"
        size="icon"
        aria-label="Back"
        className="tw-h-8 tw-w-7 tw-shrink-0 tw-text-muted hover:tw-text-normal"
        onClick={onBack}
      >
        <ChevronLeft className="tw-size-4" />
      </Button>
      <h2 className="tw-m-0 tw-truncate tw-text-ui-medium tw-font-semibold tw-text-normal">
        {title}
      </h2>
    </div>
  );
}

interface AllChatsSearchRowProps {
  search: React.ReactNode;
  filter: React.ReactNode;
}

export function AllChatsSearchRow({ search, filter }: AllChatsSearchRowProps): React.ReactElement {
  return (
    <div className="tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-pb-2 tw-pt-3">
      {search}
      {filter}
    </div>
  );
}
