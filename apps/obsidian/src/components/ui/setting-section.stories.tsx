import { SettingItem } from "@/components/ui/setting-item";
import { Button } from "@/components/ui/button";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { SettingPageHeading, SettingSection } from "./setting-section";

type SettingSectionProps = React.ComponentProps<typeof SettingSection>;

const meta = {
  title: "UI/Setting Section",
  component: SettingSection,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: {
    label: "Agents",
    children: (
      <>
        <SettingItem
          type="switch"
          title="Notification"
          description="Play a sound when an agent finishes."
          checked
        />
        <SettingItem
          type="select"
          title="Sound"
          value="piano"
          options={[{ label: "Piano key", value: "piano" }]}
        />
      </>
    ),
  },
} satisfies Meta<SettingSectionProps>;
export default meta;

export const WithHeading: StoryObj<SettingSectionProps> = {};

export const WithoutHeading: StoryObj<SettingSectionProps> = { args: { label: undefined } };

export const PageHeading: StoryObj<SettingSectionProps> = {
  render: () => (
    <SettingPageHeading
      title="Self-Host Mode"
      description="Use your own servers for models and document processing."
    />
  ),
};

export const PageHeadingWithAction: StoryObj<SettingSectionProps> = {
  render: () => (
    <SettingPageHeading
      title="Custom commands"
      description="Saved prompts. Run them from the right-click menu or by typing / in chat."
      action={<Button>Add command</Button>}
    />
  ),
};
