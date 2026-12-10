import { toggleAgentPin } from "@/agents/agentMode/ui/AgentProfile";
import { AgentRoster, type LockedRoster } from "@/agents/ui/AgentRoster";
import { saveDefaultTeammate, type AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import React from "react";

export interface CopilotHomeFacesProps {
  teammates: AgentHomeTeammates;
  store: Parameters<typeof toggleAgentPin>[0] | undefined;
  openProfile: (slug: string) => void;
  locked: Pick<LockedRoster, "onOpen"> | undefined;
  large?: boolean;
  chatsListed: boolean;
}

export function CopilotHomeFaces({
  teammates,
  store,
  openProfile,
  locked,
  large,
  chatsListed,
}: CopilotHomeFacesProps): React.ReactElement {
  return (
    <AgentRoster
      layout={large ? "large-row" : "row"}
      agents={teammates.agents}
      selectedSlug={teammates.selected?.slug ?? null}
      onSelect={(slug) => void teammates.select(slug)}
      newAgent={teammates.newAgent}
      onOpenProfile={openProfile}
      onTogglePin={(agent) => {
        if (store) void toggleAgentPin(store, agent);
      }}
      needsSetup={teammates.needsSetup}
      defaultTeammate={{ slug: teammates.defaultSlug, onSet: saveDefaultTeammate }}
      locked={locked && { onOpen: locked.onOpen, note: null }}
      emptyHero={null}
      chatsListed={chatsListed}
    />
  );
}
