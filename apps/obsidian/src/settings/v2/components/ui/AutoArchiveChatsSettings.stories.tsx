import type { Meta, StoryObj } from "@/lib/story";
import {
  AutoArchiveChatsSettings,
  type AutoArchiveChatsSettingsProps,
} from "./AutoArchiveChatsSettings";

const meta = {
  title: "Settings/Auto-archive chats",
  component: AutoArchiveChatsSettings,
  args: {
    enabled: true,
    onEnabledChange: () => undefined,
    hours: 48,
    onHoursChange: () => undefined,
  },
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<AutoArchiveChatsSettingsProps>;
export default meta;

export const On: StoryObj<AutoArchiveChatsSettingsProps> = {};

export const Off: StoryObj<AutoArchiveChatsSettingsProps> = {
  args: { enabled: false },
};
