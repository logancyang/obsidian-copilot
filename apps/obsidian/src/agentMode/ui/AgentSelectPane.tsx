import { CopilotHomeTour } from "@/agentMode/ui/home/CopilotHomeTour";
import React from "react";

export interface AgentSelectPaneProps {
  children: React.ReactNode;
  controls: React.ReactNode;
}

export const AgentSelectPane: React.FC<AgentSelectPaneProps> = ({ children, controls }) => (
  <div
    data-agent-setup=""
    className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden"
  >
    <div className="tw-flex tw-justify-end tw-px-2 tw-pt-2">
      <CopilotHomeTour setup />
    </div>
    <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-y-auto tw-p-2">
      <div className="tw-m-auto tw-w-full">{children}</div>
    </div>
    {controls}
  </div>
);
