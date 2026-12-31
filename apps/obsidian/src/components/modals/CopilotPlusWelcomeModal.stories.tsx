import type { Meta, StoryObj } from "@/lib/story";
import {
  CopilotPlusWelcomeModalContent,
  type CopilotPlusWelcomeModalContentProps,
} from "./CopilotPlusWelcomeModal";

const meta = {
  title: "Modals/Copilot Welcome",
  component: CopilotPlusWelcomeModalContent,
  args: {
    everythingOn: true,
    onConfirm: () => undefined,
    onCancel: () => undefined,
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<CopilotPlusWelcomeModalContentProps>;
export default meta;

export const OnPlusTab: StoryObj<CopilotPlusWelcomeModalContentProps> = {};

export const OnBasicTab: StoryObj<CopilotPlusWelcomeModalContentProps> = {
  args: { onOpenPlusTab: () => undefined },
};

export const SomeSwitchOff: StoryObj<CopilotPlusWelcomeModalContentProps> = {
  args: { everythingOn: false, onOpenPlusTab: () => undefined },
};
