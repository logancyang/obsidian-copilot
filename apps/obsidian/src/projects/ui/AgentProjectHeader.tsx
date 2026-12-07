import { TruncatedText } from "@/components/TruncatedText";
import { Button } from "@/components/ui/button";
import { ProjectFolderIcon } from "@/projects/ui/ProjectFolderIcon";
import { ProjectInfoPopover, type ProjectInfoPopoverProps } from "@/projects/ui/ProjectInfoPopover";
import React, { memo } from "react";

interface AgentProjectHeaderProps {
  projectName: string;
  onOpenHome: () => void;
  menu?: ProjectInfoPopoverProps;
  isProjectHome?: boolean;
  orphaned?: boolean;
}

export const AgentProjectHeader = memo(
  ({
    projectName,
    onOpenHome,
    menu,
    isProjectHome = false,
    orphaned = false,
  }: AgentProjectHeaderProps): React.ReactElement => {
    if (orphaned) {
      return (
        <span className="tw-min-w-0 tw-truncate tw-px-1.5 tw-text-ui-small tw-text-muted">
          This project no longer exists
        </span>
      );
    }
    return (
      <div className="tw-flex tw-min-w-0 tw-items-center">
        {isProjectHome ? (
          <span
            aria-current="page"
            className="tw-flex tw-min-w-0 tw-items-center tw-gap-1.5 tw-px-1.5"
          >
            <ProjectFolderIcon />
            <TruncatedText
              className="tw-min-w-0 tw-text-ui-small tw-font-semibold tw-text-normal"
              tooltipContent={projectName}
            >
              {projectName}
            </TruncatedText>
          </span>
        ) : (
          <Button
            variant="ghost2"
            size="sm"
            onClick={onOpenHome}
            aria-label={`Go to ${projectName} home`}
            className="tw-group tw-min-w-0 tw-cursor-pointer tw-justify-start tw-gap-1.5 tw-px-1.5 tw-text-normal"
          >
            <ProjectFolderIcon />
            <TruncatedText
              className="tw-min-w-0 tw-text-ui-small tw-font-medium group-hover:tw-text-accent group-hover:tw-underline group-focus-visible:tw-text-accent group-focus-visible:tw-underline"
              tooltipContent={projectName}
            >
              {projectName}
            </TruncatedText>
          </Button>
        )}
        {menu && <ProjectInfoPopover {...menu} />}
      </div>
    );
  }
);

AgentProjectHeader.displayName = "AgentProjectHeader";
