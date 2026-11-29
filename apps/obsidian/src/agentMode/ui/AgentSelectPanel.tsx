import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { ViewId } from "@/agentMode/session/types";
import { AgentSelectView } from "@/agentMode/ui/AgentSelectView";
import { useAgentSelect } from "@/agentMode/ui/useAgentSelect";
import type CopilotPlugin from "@/main";
import React from "react";

interface Props {
  plugin: CopilotPlugin;
  manager: AgentSessionManager;
  view: ViewId;
}

export const AgentSelectPanel: React.FC<Props> = ({ plugin, manager, view }) => {
  const { rows, selectedId, select, cta, runCta } = useAgentSelect(plugin, manager, view);
  return (
    <AgentSelectView
      rows={rows}
      selectedId={selectedId}
      onSelect={select}
      ctaLabel={cta.label}
      footerNote={cta.note}
      onCta={runCta}
      ctaDisabled={cta.action === "wait"}
    />
  );
};
