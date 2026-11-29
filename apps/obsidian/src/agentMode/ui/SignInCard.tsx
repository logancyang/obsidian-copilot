import { AgentStatusCard } from "@/agentMode/ui/AgentStatusCard";
import React from "react";

export interface SignInCardProps {
  agentName: string;
  signingIn: boolean;
  signInUrl: string | null;
  onSignIn: () => void;
}

export const SignInCard: React.FC<SignInCardProps> = ({
  agentName,
  signingIn,
  signInUrl,
  onSignIn,
}) => (
  <AgentStatusCard
    tone="warning"
    layout="row"
    message={signingIn ? `Signing in to ${agentName}…` : `${agentName} not signed in`}
    action={
      signingIn
        ? signInUrl
          ? { label: "Open sign-in page", href: signInUrl }
          : undefined
        : { label: "Sign in", onClick: onSignIn }
    }
  />
);
