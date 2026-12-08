import { agentTitle } from "@/agents/agentTitle";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import { AgentFace } from "@/agents/ui/AgentFace";
import React from "react";

export interface AgentIdentityCardProps {
  agent: CustomAgent;
  chatLabel: string;
}

export function AgentIdentityCard({ agent, chatLabel }: AgentIdentityCardProps) {
  return (
    <div className="tw-flex tw-items-center tw-gap-2.5">
      <AgentFace src={agent.faceSrc} size="m" />
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5">
        <span className="tw-truncate tw-text-sm tw-font-semibold tw-text-normal">{agent.name}</span>
        <span className="tw-truncate tw-text-ui-smaller tw-text-muted">{agentTitle(agent)}</span>
        <span className="tw-truncate tw-text-ui-smaller tw-text-faint">
          Working with you in {chatLabel}
        </span>
      </div>
    </div>
  );
}
