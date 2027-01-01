import { Button } from "@/components/ui/button";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingSection } from "@/components/ui/setting-section";
import { SettingSwitch } from "@/components/ui/setting-switch";
import React from "react";

export interface DebuggingSupportSectionProps {
  debug: boolean;
  onDebugChange: (checked: boolean) => void;
  frameLogEnabled: boolean;
  onFrameLogChange: (checked: boolean) => void;
  onReportIssue: () => void;
  offerFeedbackCards: boolean;
  onOfferFeedbackCardsChange: (checked: boolean) => void;
  onOpenFrameLog: React.MouseEventHandler<HTMLButtonElement>;
  onClearFrameLog: React.MouseEventHandler<HTMLButtonElement>;
}

export const DebuggingSupportSection: React.FC<DebuggingSupportSectionProps> = ({
  debug,
  onDebugChange,
  frameLogEnabled,
  onFrameLogChange,
  onReportIssue,
  offerFeedbackCards,
  onOfferFeedbackCardsChange,
  onOpenFrameLog,
  onClearFrameLog,
}) => (
  <SettingSection>
    <SettingItem
      type="custom"
      title="Report an issue"
      description="Review a screenshot and recent logs, upload them privately, then open a GitHub issue."
    >
      <Button variant="default" size="sm" onClick={onReportIssue}>
        Report an issue
      </Button>
    </SettingItem>

    <SettingItem
      type="switch"
      title="Offer feedback reports in Copilot Chat"
      description="Draft a report when something goes wrong. Nothing is sent unless you press Report."
      checked={offerFeedbackCards}
      onCheckedChange={onOfferFeedbackCardsChange}
    />

    <SettingItem
      type="switch"
      title="Debug mode"
      description="Log chat activity to the developer console."
      checked={debug}
      onCheckedChange={onDebugChange}
    />

    <SettingItem
      type="custom"
      title="Agent activity log"
      description="Messages between Copilot and the agent. Stored on this device only, and can include your prompts and notes in plain text."
    >
      <div className="tw-flex tw-items-center tw-gap-2">
        <SettingSwitch checked={frameLogEnabled} onCheckedChange={onFrameLogChange} />
        <Button variant="secondary" size="sm" onClick={onOpenFrameLog}>
          Open
        </Button>
        <Button variant="secondary" size="sm" onClick={onClearFrameLog}>
          Clear
        </Button>
      </div>
    </SettingItem>
  </SettingSection>
);
