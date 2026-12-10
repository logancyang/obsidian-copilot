import { Search } from "lucide-react";
import React from "react";

interface CopilotHomeSearchFieldProps {
  onOpen: () => void;
}

export function CopilotHomeSearchField({
  onOpen,
}: CopilotHomeSearchFieldProps): React.ReactElement {
  return (
    <button
      type="button"
      className="clickable-icon tw-mr-1 tw-flex tw-h-7 tw-min-w-0 tw-flex-1 tw-cursor-pointer tw-items-center tw-justify-start tw-gap-1.5 tw-rounded-[6px] tw-border tw-border-solid tw-border-border tw-bg-primary tw-px-2 tw-py-0 tw-text-ui-small tw-font-normal tw-leading-[1.4] tw-text-faint tw-opacity-100 tw-shadow-none hover:tw-bg-primary hover:tw-text-faint focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring"
      onClick={onOpen}
    >
      <Search className="tw-size-3.5 tw-shrink-0" />
      <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-left">
        Search chats, notes, actions
      </span>
    </button>
  );
}
