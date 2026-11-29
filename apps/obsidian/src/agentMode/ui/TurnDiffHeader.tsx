import type { TurnFileChange } from "@/agentMode/session/types";
import { FileChangeCounts, FileChangeStatusBadge } from "@/agentMode/ui/FileChangeSummary";
import type { ChangeStep } from "@/agentMode/ui/renderedDiff/ChangeScroller";
import { RevokeButton } from "@/agentMode/ui/RevokeButton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOpenLinkClickProps } from "@copilot/core/openLinkClickProps";
import type { OpenPane } from "@copilot/core/uiShell";
import { ChevronDown, ChevronUp } from "lucide-react";
import React from "react";

export interface ChangeStepperProps {
  current: number;
  total: number;
  onStep: (direction: ChangeStep) => void;
}

export interface RevokeAllProps {
  changedAfterTurn: boolean;
  onRevokeAll: () => void;
}

export interface TurnDiffHeaderProps {
  path: string;
  status: TurnFileChange["status"];
  additions: number;
  deletions: number;
  changes?: ChangeStepperProps;
  revokeAll?: RevokeAllProps;
  onOpenNote?: (pane: OpenPane) => void;
}

export const TurnDiffHeader: React.FC<TurnDiffHeaderProps> = ({
  path,
  status,
  additions,
  deletions,
  changes,
  revokeAll,
  onOpenNote,
}) => (
  <div className="copilot-divider-b tw-px-[var(--file-margins)] tw-py-2">
    <div className="tw-mx-auto tw-flex tw-max-w-[var(--file-line-width)] tw-flex-wrap tw-items-center tw-gap-2">
      <span title={path} className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-sm tw-text-muted">
        {path}
      </span>
      <FileChangeStatusBadge status={status} />
      <FileChangeCounts additions={additions} deletions={deletions} />
      {changes && changes.total > 0 ? <ChangeStepper {...changes} /> : null}
      {revokeAll ? <RevokeAllButton {...revokeAll} /> : null}
      {onOpenNote ? <OpenNoteButton onOpen={onOpenNote} /> : null}
    </div>
  </div>
);

interface OpenNoteButtonProps {
  onOpen: (pane: OpenPane) => void;
}

const OpenNoteButton: React.FC<OpenNoteButtonProps> = ({ onOpen }) => {
  const openLinkClickProps = useOpenLinkClickProps();
  return (
    <Button
      variant="link"
      size="sm"
      className="tw-ml-2 !tw-h-auto tw-shrink-0 !tw-border-0 !tw-bg-transparent !tw-px-0 !tw-text-accent !tw-shadow-none"
      {...openLinkClickProps(onOpen)}
    >
      Open note
    </Button>
  );
};

const ChangeStepper: React.FC<ChangeStepperProps> = ({ current, total, onStep }) => (
  <span className="tw-ml-1 tw-flex tw-shrink-0 tw-items-center">
    <Button variant="ghost2" size="icon" aria-label="Previous change" onClick={() => onStep(-1)}>
      <ChevronUp className="tw-size-4" />
    </Button>
    <span className="tw-min-w-[6ch] tw-text-center tw-text-xs tw-tabular-nums tw-text-muted">
      {current + 1} of {total}
    </span>
    <Button variant="ghost2" size="icon" aria-label="Next change" onClick={() => onStep(1)}>
      <ChevronDown className="tw-size-4" />
    </Button>
  </span>
);

const RevokeAllButton: React.FC<RevokeAllProps> = ({ changedAfterTurn, onRevokeAll }) => (
  <RevokeButton
    label="Revoke all"
    blocked={changedAfterTurn ? "This note changed after the turn." : null}
    tooltipSide="bottom"
    className={cn("tw-ml-1 tw-shrink-0", changedAfterTurn && "tw-opacity-50")}
    onRevoke={onRevokeAll}
  />
);
