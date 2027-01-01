import { ModelEnableList } from "@/components/ui/ModelEnableList";
import { SettingSection } from "@/components/ui/setting-section";
import type { Meta, StoryObj } from "@/lib/story";
import { QuickChatModelSettings, type QuickChatModelSettingsProps } from "./QuickChatModelSettings";
import React from "react";

const meta = {
  title: "Settings/Quick Chat models",
  component: QuickChatModelSettings,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<QuickChatModelSettingsProps>;
export default meta;

const renderInCard = (args: QuickChatModelSettingsProps) => (
  <SettingSection>
    <QuickChatModelSettings {...args} />
  </SettingSection>
);

export const Configured: StoryObj<QuickChatModelSettingsProps> = {
  render: renderInCard,
  args: {
    defaultModelId: "gpt-4.1",
    options: [{ label: "GPT-4.1", value: "gpt-4.1" }],
    onDefaultModelChange: () => undefined,
    children: (
      <ModelEnableList
        groups={[
          {
            key: "byok",
            label: "OpenAI",
            badge: "BYOK",
            rows: [
              { id: "gpt-4.1", label: "GPT-4.1", enabled: true },
              { id: "gpt-4.1-mini", label: "GPT-4.1 mini", enabled: false },
            ],
          },
        ]}
        onToggle={() => undefined}
        query=""
        onQueryChange={() => undefined}
        searchPlaceholder="Search chat models…"
      />
    ),
  },
};

export const Empty: StoryObj<QuickChatModelSettingsProps> = {
  render: renderInCard,
  args: {
    defaultModelId: undefined,
    options: [],
    onDefaultModelChange: () => undefined,
    children: (
      <ModelEnableList
        groups={[]}
        onToggle={() => undefined}
        query=""
        onQueryChange={() => undefined}
        searchPlaceholder="Search chat models…"
        emptyState={
          <span>
            No models yet. Add a provider on the <span className="tw-font-medium">BYOK</span> tab to
            use it in Quick Chat.
          </span>
        }
      />
    ),
  },
};
