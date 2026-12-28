import type { Meta, StoryObj } from "@/lib/story";
import { SlopCheckPrivacyPrompt } from "@/slopCheck/ui/SlopCheckPrivacyPrompt";
import type React from "react";

type Props = React.ComponentProps<typeof SlopCheckPrivacyPrompt>;

const meta = {
  title: "AI slop check/Before the first check",
  component: SlopCheckPrivacyPrompt,
  parameters: { gallery: { host: "modal", layout: "fullscreen" } },
  args: { onAccept: () => {}, onClose: () => {} },
} satisfies Meta<Props>;
export default meta;

export const Prompt: StoryObj<Props> = { name: "Check this note for AI slop?" };
