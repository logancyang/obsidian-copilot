import type { Meta, StoryObj } from "@/lib/story";
import { SearchBoostPrompt } from "@/miyo/ui/SearchBoostPrompt";

const meta = {
  title: "Miyo/AI boost",
  component: SearchBoostPrompt,
  args: { onClose: () => undefined },
  parameters: { gallery: { host: "modal", layout: "fullscreen" } },
} satisfies Meta<React.ComponentProps<typeof SearchBoostPrompt>>;
export default meta;
export const Free: StoryObj<React.ComponentProps<typeof SearchBoostPrompt>> = {
  name: "AI boost for Copilot Plus",
};
