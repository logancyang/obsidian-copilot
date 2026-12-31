import { Badge } from "@/components/ui/badge";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { SettingItem } from "@/components/ui/setting-item";
import React from "react";

export interface FlagChatsWaitingOnYouSettingProps {
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export const FlagChatsWaitingOnYouSetting: React.FC<FlagChatsWaitingOnYouSettingProps> = ({
  checked,
  disabled,
  onCheckedChange,
}) => (
  <SettingItem
    type="switch"
    title={
      <span className="tw-inline-flex tw-items-center tw-gap-2">
        <span>Flag chats waiting on you</span>
        <Badge
          variant="outline"
          className="tw-shrink-0 tw-whitespace-nowrap tw-py-0 tw-font-normal"
        >
          Plus required
        </Badge>
      </span>
    }
    description={
      <span className="tw-inline-flex tw-items-center tw-gap-1.5">
        Copilot Plus checks whether a chat needs your attention, based on whether its last reply
        asks you something.
        <HelpTooltip content="The end of each reply is sent to Brevilabs to check." />
      </span>
    }
    checked={checked}
    disabled={disabled}
    onCheckedChange={onCheckedChange}
  />
);
