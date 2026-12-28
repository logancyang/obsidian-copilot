import React from "react";

interface ChatProjectTagProps {
  name: string;
}

export function ChatProjectTag({ name }: ChatProjectTagProps): React.ReactElement {
  return (
    <span className="tw-flex tw-min-w-0 tw-max-w-24 tw-flex-none tw-rounded-md tw-bg-[var(--recent-chat-badge,var(--background-modifier-border))] tw-px-1.5 tw-text-ui-smaller tw-leading-[1.4] tw-text-muted">
      <span className="tw-truncate" aria-label={`Project: ${name}`}>
        {name}
      </span>
    </span>
  );
}
