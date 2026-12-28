import type { Meta, StoryObj } from "@/lib/story";
import {
  ChatTabsOnboardingContent,
  type ChatTabsOnboardingContentProps,
} from "./ChatTabsOnboardingModal";

const meta = {
  title: "Modals/Chat tabs onboarding",
  component: ChatTabsOnboardingContent,
  args: { dark: true, onClose: () => undefined, onTurnOnTabs: () => undefined },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<ChatTabsOnboardingContentProps>;
export default meta;

export const Dark: StoryObj<ChatTabsOnboardingContentProps> = {};

export const Light: StoryObj<ChatTabsOnboardingContentProps> = { args: { dark: false } };
