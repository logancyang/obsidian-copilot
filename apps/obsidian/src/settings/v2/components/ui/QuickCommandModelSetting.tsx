import { SettingItem } from "@/components/ui/setting-item";
import React from "react";

export interface QuickCommandModelSettingProps {
  value: string | undefined;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}

export function QuickCommandModelSetting({
  value,
  options,
  onChange,
}: QuickCommandModelSettingProps) {
  return (
    <SettingItem
      type="select"
      title="Default quick command model"
      description="Also used by Quick Ask."
      value={value ?? ""}
      onChange={onChange}
      options={options}
      placeholder="Select model"
      controlClassName="@lg/settings:tw-w-[220px]"
    />
  );
}
