import { ModelAttributionLabel } from "@/agentMode/ui/ModelAttributionLabel";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";

const meta = {
  title: "Agent Mode/Model Attribution Label",
  component: ModelAttributionLabel,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<React.ComponentProps<typeof ModelAttributionLabel>>;
export default meta;

export const WithEffort: StoryObj<React.ComponentProps<typeof ModelAttributionLabel>> = {
  args: {
    attribution: {
      baseModelId: "sonnet",
      displayName: "Sonnet 4.5",
      effort: "high",
    },
  },
};

export const WithDefaultEffort: StoryObj<React.ComponentProps<typeof ModelAttributionLabel>> = {
  args: {
    attribution: {
      baseModelId: "sonnet",
      displayName: "Sonnet 4.5",
      effort: null,
    },
  },
};
