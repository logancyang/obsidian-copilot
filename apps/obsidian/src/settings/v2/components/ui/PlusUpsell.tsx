import { Badge } from "@/components/ui/badge";
import { Button, TextButton } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { ExternalLink } from "lucide-react";
import React, { useState } from "react";

export interface PlusUpsellProps {
  hasInactiveKey: boolean;
  isCheckingKey: boolean;
  onSeePlans: () => void;
  onSeeFeatures?: () => void;
  keyField: React.ReactNode;
}

export function PlusUpsell({
  hasInactiveKey,
  isCheckingKey,
  onSeePlans,
  onSeeFeatures,
  keyField,
}: PlusUpsellProps) {
  const [isEnteringKey, setIsEnteringKey] = useState(false);

  return (
    <section className="tw-flex tw-flex-col tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-border tw-p-4 tw-shadow-sm tw-bg-interactive-accent/10">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-sm">
        <span className="tw-font-semibold tw-text-accent">Copilot Plus</span>
        {hasInactiveKey && !isCheckingKey ? (
          <Badge className="tw-rounded-full tw-bg-error tw-text-error">Inactive</Badge>
        ) : (
          <span className="tw-text-muted">Current plan: Free</span>
        )}
      </div>
      <div className="tw-text-lg tw-font-semibold">Give your agent better tools and a team</div>
      <div className="tw-text-sm tw-text-muted">
        Ask it to research a topic across the web, YouTube and X. Hand bigger jobs to your AI
        teammates, then share the result with{" "}
        <a
          href={createProductUrl(PRODUCT_URLS.OPENARTIFACTS, "license_settings")}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent"
        >
          OpenArtifacts
        </a>
        . Pair it with{" "}
        <a
          href={createProductUrl(PRODUCT_URLS.MIYO, "license_settings")}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent"
        >
          Miyo
        </a>
        , our free desktop app, to find notes by meaning.
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4">
        <Button onClick={onSeePlans}>
          Upgrade to Plus <ExternalLink className="tw-size-4" />
        </Button>
        {onSeeFeatures && (
          <TextButton className="tw-text-sm tw-no-underline" onClick={onSeeFeatures}>
            See everything Plus adds
          </TextButton>
        )}
      </div>
      <div className="tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-border tw-pt-3">
        {isEnteringKey || hasInactiveKey ? (
          keyField
        ) : (
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-1 tw-text-sm tw-text-muted">
            License keys come with paid plans.
            <Button
              variant="ghost2"
              size="fit"
              className="tw-text-accent"
              onClick={() => setIsEnteringKey(true)}
            >
              Enter a key
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
