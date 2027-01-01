import { SettingItem } from "@/components/ui/setting-item";
import React from "react";

interface ModelOption {
  label: string;
  value: string;
}

export interface QuickChatModelSettingsProps {
  defaultModelId: string | undefined;
  options: ModelOption[];
  onDefaultModelChange: (modelId: string) => void;
  children: React.ReactNode;
}

export const QuickChatModelSettings: React.FC<QuickChatModelSettingsProps> = ({
  defaultModelId,
  options,
  onDefaultModelChange,
  children,
}) => (
  <>
    <div className="tw-py-2.5">{children}</div>
    <SettingItem
      type="select"
      title="Default model"
      value={defaultModelId ?? "Select model"}
      onChange={(value) => {
        if (value === "Select model") return;
        onDefaultModelChange(value);
      }}
      options={
        defaultModelId !== undefined
          ? options
          : [{ label: "Select model", value: "Select model" }, ...options]
      }
      placeholder="Model"
      controlClassName="@lg/settings:tw-w-[220px]"
    />
  </>
);
