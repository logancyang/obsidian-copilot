import type { Meta, StoryObj } from "@/lib/story";
import {
  FlagChatsWaitingOnYouSetting,
  type FlagChatsWaitingOnYouSettingProps,
} from "./FlagChatsWaitingOnYouSetting";

const meta = {
  title: "Settings/Flag Chats Waiting On You",
  component: FlagChatsWaitingOnYouSetting,
  args: { checked: true, disabled: false, onCheckedChange: () => undefined },
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<FlagChatsWaitingOnYouSettingProps>;
export default meta;

export const On: StoryObj<FlagChatsWaitingOnYouSettingProps> = {};

export const Off: StoryObj<FlagChatsWaitingOnYouSettingProps> = {
  args: { checked: false },
};

export const WithoutPlus: StoryObj<FlagChatsWaitingOnYouSettingProps> = {
  args: { checked: false, disabled: true },
};
