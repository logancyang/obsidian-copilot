import type { Meta, StoryObj } from "@/lib/story";
import { PlusToolsUpdateContent, type PlusToolsUpdateContentProps } from "./PlusToolsUpdateModal";

const meta = {
  title: "Modals/Plus tools update",
  component: PlusToolsUpdateContent,
  args: {
    switches: { premiumWebSearch: true, youtubeTranscripts: true, xPosts: false },
    turnedOn: ["premiumWebSearch"],
    onClose: () => undefined,
    onOpenPlusSettings: () => undefined,
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<PlusToolsUpdateContentProps>;
export default meta;

export const WebSearchTurnedOnXKeptOff: StoryObj<PlusToolsUpdateContentProps> = {};

export const NothingTurnedOn: StoryObj<PlusToolsUpdateContentProps> = {
  args: {
    switches: { premiumWebSearch: true, youtubeTranscripts: true, xPosts: true },
    turnedOn: [],
  },
};
