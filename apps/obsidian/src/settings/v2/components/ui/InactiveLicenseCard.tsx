import { Button, QuietButton } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { LicenseCardSurface } from "@/settings/v2/components/ui/LicenseCardSurface";
import { ExternalLink } from "lucide-react";
import React from "react";

export interface InactiveLicenseCardProps {
  onEnterKey: () => void;
  onRenew: () => void;
  onRemove: () => void;
  keyField?: React.ReactNode;
}

export function InactiveLicenseCard({
  onEnterKey,
  onRenew,
  onRemove,
  keyField,
}: InactiveLicenseCardProps) {
  return (
    <LicenseCardSurface className="tw-gap-2.5 tw-px-4 tw-py-3.5">
      <div className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-font-semibold">
        Copilot license
        <StatusPill tone="error">Inactive</StatusPill>
      </div>
      <div className="tw-text-ui-small tw-leading-[18px] tw-text-muted">
        Your Copilot Plus key isn&apos;t active, so paid features are off. Your free capabilities
        will continue to work.
      </div>
      {keyField ?? (
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1">
          <Button className="tw-h-[30px] tw-px-3 tw-text-ui-small" onClick={onEnterKey}>
            Enter another key
          </Button>
          <QuietButton onClick={onRenew}>
            Renew plan <ExternalLink className="tw-size-[13px]" />
          </QuietButton>
          <QuietButton onClick={onRemove}>Remove</QuietButton>
        </div>
      )}
    </LicenseCardSurface>
  );
}
