import type { Meta, StoryObj } from "@/lib/story";
import { MiyoMapPanel, type MiyoMapPanelProps } from "@/miyo/ui/MiyoMapPanel";

const meta = {
  title: "Miyo/Map Panel",
  component: MiyoMapPanel,
  args: {
    status: { kind: "off" },
    onOpenFile: () => undefined,
    onOpenMiyo: () => undefined,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<MiyoMapPanelProps>;

export default meta;

export const MiyoOff: StoryObj<MiyoMapPanelProps> = {};

export const MiyoOutdated: StoryObj<MiyoMapPanelProps> = {
  args: { status: { kind: "outdated" } },
};

export const PhoneOrTablet: StoryObj<MiyoMapPanelProps> = {
  args: { status: { kind: "needs-computer" } },
};
