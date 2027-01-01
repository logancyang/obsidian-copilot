import { SettingPageHeading } from "@/components/ui/setting-section";
import React from "react";

interface ConnectorsPageHeadingProps {
  action?: React.ReactNode;
}

export function ConnectorsPageHeading({ action }: ConnectorsPageHeadingProps): React.ReactElement {
  return (
    <SettingPageHeading
      title="Connectors"
      description="Connect your agents to Notion, Linear, Jira and more."
      action={action}
    />
  );
}
