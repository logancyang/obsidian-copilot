import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { ExternalLink } from "lucide-react";
import React, { useState } from "react";

export interface PlusUpsellProps {
  hasInactiveKey: boolean;
  isCheckingKey: boolean;
  onSeePlans: () => void;
  keyField: React.ReactNode;
}

export function PlusUpsell({
  hasInactiveKey,
  isCheckingKey,
  onSeePlans,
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
        Research the web, YouTube and X with AI teammates. Works with{" "}
        <a
          href={createProductUrl(PRODUCT_URLS.OPENARTIFACTS, "license_settings")}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent"
        >
          OpenArtifacts
        </a>{" "}
        and{" "}
        <a
          href={createProductUrl(PRODUCT_URLS.MIYO, "license_settings")}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent"
        >
          Miyo
        </a>
        .
      </div>
      <Button className="tw-self-start" onClick={onSeePlans}>
        Upgrade to Plus <ExternalLink className="tw-size-4" />
      </Button>
      <div className="tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-border tw-pt-3">
        {isEnteringKey || hasInactiveKey ? (
          keyField
        ) : (
          <div className="tw-text-sm tw-text-muted">
            <div>
              You don&apos;t need a license key for free features. Upgrade to a paid plan to get
              one.
            </div>
            Already have one?{" "}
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
