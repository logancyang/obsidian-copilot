import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { CopilotHomePageHeader } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeFilter, NO_FILTER } from "@/agentMode/ui/home/CopilotHomeFilter";
import { RelevantNotesListButton } from "@/agentMode/ui/home/CopilotHomeRelevantNotes";
import { CopilotHomeSearchField } from "@/agentMode/ui/home/CopilotHomeSearchField";
import React from "react";

const NONE: readonly never[] = Object.freeze([]);

export function homeHeader(
  relevantNotes: React.ReactNode = (
    <RelevantNotesListButton onOpenPane={() => {}} container={null}>
      {null}
    </RelevantNotesListButton>
  ),
  leading?: React.ReactNode
): React.ReactElement {
  return (
    <AgentChatHeader
      onOpenCopilotSearch={() => {}}
      onOpenSettings={() => {}}
      actions={relevantNotes}
      leading={leading}
    />
  );
}

export function pageHeader(title: string): React.ReactElement {
  return <CopilotHomePageHeader title={title} backRef={null} onBack={() => {}} />;
}

export const INERT_FILTER = (
  <CopilotHomeFilter
    filter={NO_FILTER}
    onChange={() => {}}
    teammates={NONE}
    projects={NONE}
    container={null}
  />
);

export const INERT_SEARCH = <CopilotHomeSearchField onOpen={() => {}} />;
