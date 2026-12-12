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
    description="Show Add to chat when you select text in a note, a PDF, or a LaTeX file. With this off, selecting text no longer shows it."
    checked={checked}
    onCheckedChange={onCheckedChange}
  />
);
