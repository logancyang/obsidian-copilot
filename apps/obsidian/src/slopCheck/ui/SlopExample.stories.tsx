import type { Meta, StoryObj } from "@/lib/story";
import { SlopExample } from "@/slopCheck/ui/SlopExample";
import type React from "react";

type Props = React.ComponentProps<typeof SlopExample>;

const meta = {
  title: "AI slop check/Example",
  component: SlopExample,
  parameters: { gallery: { host: "modal", layout: "fullscreen" } },
} satisfies Meta<Props>;
export default meta;

export const Example: StoryObj<Props> = {};
