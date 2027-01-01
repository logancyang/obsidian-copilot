import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingSection } from "@/components/ui/setting-section";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";

type SettingItemProps = React.ComponentProps<typeof SettingItem>;

const meta = {
  title: "UI/Setting Item",
  component: SettingItem,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<SettingItemProps>;
export default meta;

export const Rows: StoryObj<SettingItemProps> = {
  render: () => (
    <SettingSection>
      <SettingItem type="switch" title="Autosave chats as Markdown" checked />
      <SettingItem
        type="switch"
        title="Note selection toolbar"
        description="Show Add to chat when you select text in a note, a PDF, or a LaTeX file."
        checked
      />
      <SettingItem
        type="select"
        title="Send shortcut"
        value="enter"
        options={[{ label: "Enter", value: "enter" }]}
      />
      <SettingItem
        type="custom"
        fillWhenNarrow
        title="Chat note name template"
        description="Must include the date, time and topic."
      >
        <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
          <Input
            type="text"
            className="tw-w-full tw-min-w-0 @lg/settings:tw-w-[210px]"
            label="Chat note name template"
            defaultValue="{$date}_{$time}__{$topic}"
          />
          <Button variant="secondary">Apply</Button>
        </div>
      </SettingItem>
    </SettingSection>
  ),
};
