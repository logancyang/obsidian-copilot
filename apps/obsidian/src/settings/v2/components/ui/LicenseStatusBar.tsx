import { QuietButton } from "@/components/ui/button";
import { SETTING_TEXT_INSET_CLASS } from "@/components/ui/setting-section";
import { StatusPill } from "@/components/ui/status-pill";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { cn } from "@/lib/utils";
import { ExternalLink } from "lucide-react";
import React from "react";

export interface LicenseUsage {
  id: string;
  label: string;
  percent: number;
}

export const NO_LICENSE_USAGE: readonly LicenseUsage[] = Object.freeze([]);

export interface LicenseStatusBarProps {
  planLabel: string;
  usage: readonly LicenseUsage[];
  onRemove: () => void;
}

export function LicenseStatusBar({ planLabel, usage, onRemove }: LicenseStatusBarProps) {
  return (
    <section
      className={cn(
        "tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-pb-3",
        SETTING_TEXT_INSET_CLASS
      )}
    >
      <div className="tw-flex tw-flex-1 tw-basis-48 tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1">
        <div className="tw-flex tw-items-center tw-gap-2 tw-whitespace-nowrap tw-text-sm tw-font-semibold">
          Copilot license
          <StatusPill tone="success" className="tw-capitalize">
            {planLabel}
          </StatusPill>
        </div>
        {usage.length > 0 && (
          <div className="tw-whitespace-nowrap tw-text-xs tw-text-muted">
            {usage.map(({ id, label, percent }, index) => (
              <React.Fragment key={id}>
                {index > 0 && " · "}
                {label}{" "}
                <strong
                  className={cn(
                    "tw-font-semibold",
                    percent >= 100 ? "tw-text-error" : "tw-text-normal"
                  )}
                >
                  {percent}%
                </strong>
              </React.Fragment>
            ))}{" "}
            used
          </div>
        )}
      </div>
      <div className="tw-flex tw-items-center tw-gap-4">
        <QuietButton asChild>
          <a
            href={createProductUrl(PRODUCT_URLS.COPILOT_DASHBOARD, "license_settings")}
            target="_blank"
            rel="noopener noreferrer"
          >
            Manage plan <ExternalLink className="tw-size-[13px]" />
          </a>
        </QuietButton>
        <QuietButton onClick={onRemove}>Remove</QuietButton>
      </div>
    </section>
  );
}
