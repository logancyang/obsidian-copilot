import { SettingItem } from "@/components/ui/setting-item";
import React from "react";

export interface NoteSelectionToolbarSettingProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export const NoteSelectionToolbarSetting: React.FC<NoteSelectionToolbarSettingProps> = ({
  checked,
  onCheckedChange,
}) => (
  <SettingItem
    type="switch"
    title="Note selection toolbar"
    description="Show Add to chat and Quick Ask when you select text in a note. With this off, selecting note text no longer shows them, and both stay in the right-click Copilot menu."
    checked={checked}
    onCheckedChange={onCheckedChange}
  />
);
