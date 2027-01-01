import { SettingItem } from "@/components/ui/setting-item";
import { SettingSection } from "@/components/ui/setting-section";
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
  <SettingSection>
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
      controlClassName="sm:tw-w-[220px]"
    />
    <div className="tw-py-4">{children}</div>
  </SettingSection>
);
