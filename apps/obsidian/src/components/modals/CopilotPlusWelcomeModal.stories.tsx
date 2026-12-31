import type { Meta, StoryObj } from "@/lib/story";
import {
  CopilotPlusWelcomeModalContent,
  type CopilotPlusWelcomeModalContentProps,
} from "./CopilotPlusWelcomeModal";

const meta = {
  title: "Modals/Copilot Welcome",
  component: CopilotPlusWelcomeModalContent,
  args: {
    plan: { teammates: true, connectors: true, aiBoost: true },
    onConfirm: () => undefined,
    onCancel: () => undefined,
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<CopilotPlusWelcomeModalContentProps>;
export default meta;

export const FullPlan: StoryObj<CopilotPlusWelcomeModalContentProps> = {};

export const PlanWithoutConnectorsOrTeammates: StoryObj<CopilotPlusWelcomeModalContentProps> = {
  args: { plan: { teammates: false, connectors: false, aiBoost: true } },
};

export const OnBasicTab: StoryObj<CopilotPlusWelcomeModalContentProps> = {
  args: { onOpenPlusTab: () => undefined },
};
