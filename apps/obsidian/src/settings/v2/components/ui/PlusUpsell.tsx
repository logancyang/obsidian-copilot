import { Button, QuietButton, TextButton } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { LicenseCardSurface } from "@/settings/v2/components/ui/LicenseCardSurface";
import { ExternalLink } from "lucide-react";
import React from "react";

export interface PlusUpsellProps {
  onSeePlans: () => void;
  onEnterKey: () => void;
  onSeeFeatures?: () => void;
  keyField?: React.ReactNode;
}

export function PlusUpsell({ onSeePlans, onEnterKey, onSeeFeatures, keyField }: PlusUpsellProps) {
  return (
    <LicenseCardSurface className="tw-gap-3 tw-p-5">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-sm">
        <span className="tw-font-semibold tw-text-accent">Copilot Plus</span>
        <span className="tw-text-muted">Current plan: Free</span>
      </div>
      <div className="tw-text-lg tw-font-semibold tw-leading-normal">
        Give your agent better tools and a team
      </div>
      <div className="tw-text-sm tw-leading-5 tw-text-muted">
        Ask it to research a topic across the web, YouTube and X. Hand bigger jobs to your AI
        teammates, then share the result with{" "}
        <a
          href={createProductUrl(PRODUCT_URLS.OPENARTIFACTS, "license_settings")}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent tw-no-underline hover:tw-underline"
        >
          OpenArtifacts
        </a>
        . Pair it with{" "}
        <a
          href={createProductUrl(PRODUCT_URLS.MIYO, "license_settings")}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent tw-no-underline hover:tw-underline"
        >
          Miyo
        </a>
        , our free desktop app, to find notes by meaning.
        {onSeeFeatures && (
          <>
            {" "}
            Explore how it empowers you{" "}
            <TextButton
              className="tw-inline tw-text-sm tw-font-normal tw-leading-5"
              onClick={onSeeFeatures}
            >
              on the Plus tab
            </TextButton>
            .
          </>
        )}
      </div>
      {keyField ?? (
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1">
          <Button className="tw-gap-1.5 tw-px-3 tw-text-ui-small" onClick={onSeePlans}>
            Upgrade to Plus <ExternalLink className="tw-size-[13px]" />
          </Button>
          <QuietButton onClick={onEnterKey}>Enter license key</QuietButton>
        </div>
      )}
    </LicenseCardSurface>
  );
}
