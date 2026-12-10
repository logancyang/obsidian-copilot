import { SettingItem } from "@/components/ui/setting-item";
import React from "react";

const DURATIONS = [
  { label: "24 hours", value: 24 },
  { label: "48 hours", value: 48 },
  { label: "3 days", value: 72 },
  { label: "5 days", value: 120 },
  { label: "7 days", value: 168 },
];

export interface AutoArchiveChatsSettingsProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  hours: number;
  onHoursChange: (hours: number) => void;
}

export const AutoArchiveChatsSettings: React.FC<AutoArchiveChatsSettingsProps> = ({
  enabled,
  onEnabledChange,
  hours,
  onHoursChange,
}) => (
  <>
    <SettingItem
      type="switch"
      title="Auto-archive chats"
      description="Chats with no reply for a while move out of the list on the Copilot home. Pin or bookmark a chat to keep it."
      checked={enabled}
      onCheckedChange={onEnabledChange}
    />
    {enabled && (
      <SettingItem
        type="select"
        title="Archive after"
        description="How long a chat stays in the list after its last reply."
        value={hours}
        onChange={(value) => onHoursChange(Number(value))}
        options={DURATIONS}
      />
    )}
  </>
);
