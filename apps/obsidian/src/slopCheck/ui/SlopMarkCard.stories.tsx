import type { Meta, StoryObj } from "@/lib/story";
import { SlopMarkCard } from "@/slopCheck/ui/SlopMarkCard";
import type React from "react";

type Props = React.ComponentProps<typeof SlopMarkCard>;

const meta = {
  title: "AI slop check/Mark card",
  component: SlopMarkCard,
  parameters: { gallery: { host: "popover", layout: "padded" } },
  args: { lang: "en", onDismiss: () => {} },
} satisfies Meta<Props>;
export default meta;

export const Strong: StoryObj<Props> = {
  args: { mark: { pattern: "contrast", strength: "strong" } },
};
export const ChineseNote: StoryObj<Props> = {
  args: { lang: "zh", mark: { pattern: "punch", strength: "strong" } },
};
export const Light: StoryObj<Props> = { args: { mark: { pattern: "tail", strength: "light" } } };
