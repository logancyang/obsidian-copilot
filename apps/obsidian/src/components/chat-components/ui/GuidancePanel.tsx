import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import React from "react";

interface GuidancePanelProps {
  id:
    | "download"
    | "unavailable"
    | "vault-not-registered"
    | "no-matches"
    | "no-text"
    | "indexing"
    | "index-error"
    | "excluded"
    | "no-usable-context"
    | "request-too-large"
    | "request-error"
    | "not-indexed";
  title: string;
  description: string;
  children?: React.ReactNode;
}

export function GuidancePanel({
  id,
  title,
  description,
  children,
}: GuidancePanelProps): React.ReactElement {
  return (
    <div className="tw-flex tw-w-full tw-justify-center">
      <div
        data-miyo-guidance={id}
        className="tw-flex tw-w-full tw-max-w-xs tw-flex-col tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-border tw-bg-secondary tw-p-5 tw-text-left"
      >
        <div className="tw-flex tw-flex-col tw-gap-1">
          <span className="tw-text-sm tw-font-semibold tw-text-normal">{title}</span>
          <span className="tw-text-xs tw-leading-normal tw-text-muted">{description}</span>
        </div>
        {children && (
          <div className="tw-flex tw-flex-wrap tw-justify-start tw-gap-2">{children}</div>
        )}
      </div>
    </div>
  );
}

interface MiyoSetupGuidanceProps {
  title: string;
  description: string;
  downloadUrl: string;
  onSetUp: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function MiyoSetupButtons({
  downloadUrl,
  onSetUp,
}: Omit<MiyoSetupGuidanceProps, "title" | "description">): React.ReactElement {
  return (
    <>
      <Button asChild variant="secondary" size="sm">
        <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
          <Download className="tw-size-3.5" />
          Download Miyo
        </a>
      </Button>
      <Button variant="default" size="sm" onClick={onSetUp}>
        Set up in Copilot
      </Button>
    </>
  );
}

export function MiyoSetupGuidance({
  title,
  description,
  downloadUrl,
  onSetUp,
}: MiyoSetupGuidanceProps): React.ReactElement {
  return (
    <GuidancePanel id="download" title={title} description={description}>
      <MiyoSetupButtons downloadUrl={downloadUrl} onSetUp={onSetUp} />
    </GuidancePanel>
  );
}
