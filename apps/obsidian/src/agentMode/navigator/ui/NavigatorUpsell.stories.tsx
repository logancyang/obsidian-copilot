import {
  NavigatorUpsellContent,
  type NavigatorUpsellContentProps,
} from "@/agentMode/navigator/ui/NavigatorUpsell";
import type { Meta, StoryObj } from "@/lib/story";

const meta = {
  title: "Agent Mode/Navigator Upsell",
  component: NavigatorUpsellContent,
  args: { onClose: () => undefined },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<NavigatorUpsellContentProps>;
export default meta;

export const UpgradeDialog: StoryObj<NavigatorUpsellContentProps> = {};
