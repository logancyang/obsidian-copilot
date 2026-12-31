import type { Meta, StoryObj } from "@/lib/story";
import { PlusToolsUpdateContent, type PlusToolsUpdateContentProps } from "./PlusToolsUpdateModal";

const meta = {
  title: "Modals/Plus tools update",
  component: PlusToolsUpdateContent,
  args: {
    switches: { premiumWebSearch: true, youtubeTranscripts: true, xPosts: false },
    onClose: () => undefined,
    onOpenPlusSettings: () => undefined,
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<PlusToolsUpdateContentProps>;
export default meta;

export const XOff: StoryObj<PlusToolsUpdateContentProps> = {};

export const AllOn: StoryObj<PlusToolsUpdateContentProps> = {
  args: { switches: { premiumWebSearch: true, youtubeTranscripts: true, xPosts: true } },
};
