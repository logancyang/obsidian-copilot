import { Button } from "@/components/ui/button";
import { SettingItem } from "@/components/ui/setting-item";
import { cn } from "@/lib/utils";
import { type CapabilityStatus } from "@/miyo/miyoStatusStore";
import { ArrowUpRight } from "lucide-react";
import React from "react";

const STATUS_TEXT_CLASS: Record<CapabilityStatus, string> = {
  available: "tw-text-success",
  unavailable: "tw-text-warning",
  unknown: "tw-text-faint",
  stale: "tw-text-faint",
  syncing: "tw-text-muted",
};

const STATUS_DOT_CLASS: Record<CapabilityStatus, string> = {
  available: "tw-bg-success",
  unavailable: "tw-bg-warning/80",
  unknown: "tw-bg-faint/40",
  stale: "tw-bg-faint/40",
  syncing: "tw-bg-interactive-accent tw-animate-pulse",
};

export interface MiyoStatusRowProps {
  title: React.ReactNode;
  description: React.ReactNode;
  status: CapabilityStatus;
  statusText: React.ReactNode;
  actionLabel: string;
  onAction: () => void;
  remoteInstruction?: string;
  disabled?: boolean;
}

export const MiyoStatusRow: React.FC<MiyoStatusRowProps> = ({
  title,
  description,
  status,
  statusText,
  actionLabel,
  onAction,
  remoteInstruction,
  disabled = false,
}) => (
  <SettingItem
    type="custom"
    title={title}
    description={
      <>
        {description}
        <div
          className={cn("tw-mt-1.5 tw-flex tw-items-center tw-gap-1.5", STATUS_TEXT_CLASS[status])}
        >
          <span
            className={cn("tw-size-1.5 tw-shrink-0 tw-rounded-full", STATUS_DOT_CLASS[status])}
          />
          {statusText}
        </div>
      </>
    }
  >
    {remoteInstruction ? (
      <span className="tw-text-xs tw-text-muted">{remoteInstruction}</span>
    ) : (
      <Button variant="secondary" size="sm" onClick={onAction} disabled={disabled}>
        {actionLabel} <ArrowUpRight className="tw-size-3" />
      </Button>
    )}
  </SettingItem>
);
