import { SignInCard, type SignInCardProps } from "@/agentMode/ui/SignInCard";
import type { Meta, StoryObj } from "@/lib/story";

const meta = {
  title: "Agent Mode/Sign In Card",
  component: SignInCard,
  args: { agentName: "Codex", signingIn: false, signInUrl: null, onSignIn: () => {} },
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<SignInCardProps>;
export default meta;

export const SignedOut: StoryObj<SignInCardProps> = {};

export const SigningIn: StoryObj<SignInCardProps> = {
  args: { signingIn: true },
};

export const SigningInWithBrowserLink: StoryObj<SignInCardProps> = {
  args: { agentName: "Claude", signingIn: true, signInUrl: "https://claude.ai/oauth/authorize" },
};
