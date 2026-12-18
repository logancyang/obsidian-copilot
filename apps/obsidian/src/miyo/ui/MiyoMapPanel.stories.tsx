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

const SAMPLE_MAP_PAGE = `data:text/html,${encodeURIComponent(
  '<body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b0d1a;color:#c9cde0;font:14px system-ui">Miyo\'s Map page fills this frame</body>'
)}<!--`;

export const MiyoRunning: StoryObj<MiyoMapPanelProps> = {
  args: { status: { kind: "live", baseUrl: SAMPLE_MAP_PAGE } },
};
