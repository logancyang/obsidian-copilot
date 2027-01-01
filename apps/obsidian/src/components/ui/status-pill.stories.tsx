import type { Meta, StoryObj } from "@/lib/story";
import { StatusPill, type StatusPillProps } from "./status-pill";

const meta = {
  title: "UI/Status Pill",
  component: StatusPill,
  args: { tone: "success", children: "Ready" },
} satisfies Meta<StatusPillProps>;
export default meta;

export const Success: StoryObj<StatusPillProps> = {};

export const ErrorTone: StoryObj<StatusPillProps> = {
  args: { tone: "error", children: "Inactive" },
};

export const Neutral: StoryObj<StatusPillProps> = {
  args: { tone: "neutral", children: "Checking…" },
};

export const Accent: StoryObj<StatusPillProps> = {
  args: { tone: "accent", children: 3 },
};
