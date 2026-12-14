import type { Meta, StoryObj } from "@/lib/story";
import { SearchBoostPrompt } from "@/miyo/ui/SearchBoostPrompt";
const meta = {
  title: "Miyo/AI boost",
  component: SearchBoostPrompt,
  args: { plus: true, onEnable: () => undefined, onClose: () => undefined },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<React.ComponentProps<typeof SearchBoostPrompt>>;
export default meta;
export const Plus: StoryObj<React.ComponentProps<typeof SearchBoostPrompt>> = {
  name: "Boost note search",
};
export const Free: StoryObj<React.ComponentProps<typeof SearchBoostPrompt>> = {
  name: "Boost note search",
  args: { plus: false },
};
