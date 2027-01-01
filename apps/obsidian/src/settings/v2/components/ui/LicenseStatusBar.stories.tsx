import type { Meta, StoryObj } from "@/lib/story";
import { LicenseStatusBar, type LicenseStatusBarProps } from "./LicenseStatusBar";

const meta = {
  title: "Settings/License Status Bar",
  component: LicenseStatusBar,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: {
    planLabel: "plus",
    usage: [
      { id: "five_hour", label: "5h", percent: 12 },
      { id: "weekly", label: "Weekly", percent: 34 },
    ],
    onRemove: () => {},
  },
} satisfies Meta<LicenseStatusBarProps>;
export default meta;

export const Plus: StoryObj<LicenseStatusBarProps> = {};

export const Lifetime: StoryObj<LicenseStatusBarProps> = { args: { planLabel: "Lifetime" } };

export const LimitReached: StoryObj<LicenseStatusBarProps> = {
  args: {
    usage: [
      { id: "five_hour", label: "5h", percent: 100 },
      { id: "weekly", label: "Weekly", percent: 71 },
    ],
  },
};

export const UsageUnreadable: StoryObj<LicenseStatusBarProps> = { args: { usage: [] } };
