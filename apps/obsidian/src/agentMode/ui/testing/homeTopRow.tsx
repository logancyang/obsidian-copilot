import { CopilotHomeFilter, NO_FILTER } from "@/agentMode/ui/home/CopilotHomeFilter";
import type { CopilotHomeFrameProps } from "@/agentMode/ui/home/CopilotHomeFrame";
import { RelevantNotesListButton } from "@/agentMode/ui/home/CopilotHomeRelevantNotes";
import React from "react";

const NO_PROJECT_NAMES: Readonly<Record<string, string>> = Object.freeze({});
const NONE: readonly never[] = Object.freeze([]);

export const HOME_TOP_ROW: Pick<CopilotHomeFrameProps, "filter" | "relevantNotes"> = {
  filter: (
    <CopilotHomeFilter
      filter={NO_FILTER}
      onChange={() => {}}
      teammates={NONE}
      projectNamesById={NO_PROJECT_NAMES}
      archivedProjects={NONE}
    />
  ),
  relevantNotes: <RelevantNotesListButton onOpenPane={() => {}}>{null}</RelevantNotesListButton>,
};
