import { Badge } from "@/components/ui/badge";
import { TextButton } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import React from "react";

export interface PlusLicenseCardProps {
  planLabel?: string;
  keyField: React.ReactNode;
  onSeeFeatures?: () => void;
  children?: React.ReactNode;
}

export function PlusLicenseCard({
  planLabel,
  keyField,
  onSeeFeatures,
  children,
}: PlusLicenseCardProps) {
  return (
    <section className="tw-flex tw-flex-col tw-gap-4 tw-rounded-xl tw-border tw-border-solid tw-border-border tw-p-4 tw-shadow-sm tw-bg-interactive-accent/10">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-lg tw-font-semibold">
        <span>Copilot license</span>
        {planLabel && (
          <Badge className="tw-h-5 tw-rounded-full tw-bg-success tw-px-2 tw-py-0 tw-text-xs tw-font-medium tw-capitalize tw-text-success">
            {planLabel}
          </Badge>
        )}
      </div>
      <div className="tw-flex tw-flex-col tw-gap-2 tw-text-sm tw-text-muted">
        <div>
          <a
            href={createProductUrl(PRODUCT_URLS.COPILOT_PRICING, "settings")}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-font-semibold tw-text-accent"
          >
            Copilot paid plans
          </a>{" "}
          add <strong className="tw-font-semibold tw-text-normal">premium chat models</strong> and{" "}
          <strong className="tw-font-semibold tw-text-normal">advanced web search</strong> to your
          Copilot agentic experience. Pair it with{" "}
          <a
            href={createProductUrl(PRODUCT_URLS.MIYO, "license_settings")}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-font-semibold tw-text-accent"
          >
            Miyo
          </a>{" "}
          and turn your vault into a centralized workspace for all your AI tools across devices.
          {onSeeFeatures && (
            <>
              {" "}
              <TextButton
                className="tw-inline tw-text-sm tw-font-semibold tw-no-underline"
                onClick={onSeeFeatures}
              >
                See your Plus features
              </TextButton>
            </>
          )}
        </div>
      </div>

      {keyField}

      {children}
    </section>
  );
}
