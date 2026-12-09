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
    description="Show Add to chat and Quick Ask when you select text in a note, and Add to chat in a PDF. With this off, selecting text no longer shows them; in a note's editing view, both stay in the right-click Copilot menu."
    checked={checked}
    onCheckedChange={onCheckedChange}
  />
);
