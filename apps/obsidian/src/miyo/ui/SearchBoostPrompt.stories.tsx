import type { Meta, StoryObj } from "@/lib/story";
import { SearchBoostPrompt } from "@/miyo/ui/SearchBoostPrompt";

const dialogTitle = "AI boost for Copilot Plus";

const meta = {
  title: "Miyo/AI boost",
  component: SearchBoostPrompt,
  args: { onEnable: () => undefined, onClose: () => undefined },
  parameters: { gallery: { host: "modal", layout: "fullscreen" } },
} satisfies Meta<React.ComponentProps<typeof SearchBoostPrompt>>;
export default meta;
export const Free: StoryObj<React.ComponentProps<typeof SearchBoostPrompt>> = {
  name: dialogTitle,
  args: { plus: false },
};
export const Plus: StoryObj<React.ComponentProps<typeof SearchBoostPrompt>> = {
  name: dialogTitle,
  args: { plus: true },
};
