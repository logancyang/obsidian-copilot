import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import React from "react";

interface CopilotDialogHeadingProps {
  children: React.ReactNode;
}

export function CopilotDialogHeading({ children }: CopilotDialogHeadingProps): React.ReactElement {
  return (
    <h2 className="tw-m-0 tw-flex tw-items-center tw-gap-2.5 tw-pr-6 tw-text-ui-larger tw-font-semibold">
      <CopilotBrandIcon className="tw-size-5 tw-text-accent" />
      {children}
    </h2>
  );
}
