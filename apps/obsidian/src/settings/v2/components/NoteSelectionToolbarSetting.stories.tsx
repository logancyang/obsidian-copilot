import type { Meta, StoryObj } from "@/lib/story";
import {
  NoteSelectionToolbarSetting,
  type NoteSelectionToolbarSettingProps,
} from "./NoteSelectionToolbarSetting";

const meta = {
  title: "Settings/Note Selection Toolbar",
  component: NoteSelectionToolbarSetting,
  args: { checked: true, onCheckedChange: () => undefined },
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<NoteSelectionToolbarSettingProps>;
export default meta;

export const On: StoryObj<NoteSelectionToolbarSettingProps> = {};

export const Off: StoryObj<NoteSelectionToolbarSettingProps> = {
  args: { checked: false },
};
