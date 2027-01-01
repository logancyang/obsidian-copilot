import { SettingItem } from "@/components/ui/setting-item";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { SettingSection } from "./setting-section";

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
          description="Plays a short sound when an agent finishes a turn."
          checked
        />
        <SettingItem
          type="select"
          title="Sound"
          description="Choose which sound to play."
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
