import { Button, TextButton } from "@/components/ui/button";
import { SettingSection, SettingSectionHeading } from "@/components/ui/setting-section";
import { SettingSwitch } from "@/components/ui/setting-switch";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { cn } from "@/lib/utils";
import type { LicenseStatus } from "@/plusUtils";
import { DesktopOnlySettingsPanel } from "@/settings/v2/components/DesktopOnlySettingsPanel";
import {
  AtSign,
  ChevronRight,
  Cpu,
  Flag,
  Globe,
  Lock,
  type LucideIcon,
  Plug,
  Share,
  Sparkle,
  SquarePlay,
  Users,
} from "lucide-react";
import React from "react";

export type PlusFeatureId =
  | "premiumWebSearch"
  | "youtubeTranscripts"
  | "xPosts"
  | "openArtifacts"
  | "flagChatsWaitingOnYou"
  | "aiBoostSearch"
  | "premiumModels"
  | "copilotTeammates"
  | "connectors";

export interface PlusFeature {
  title: string;
  description: string;
  guide: string;
  icon: LucideIcon;
}

export const PLUS_FEATURES: Readonly<Record<PlusFeatureId, PlusFeature>> = Object.freeze({
  premiumWebSearch: {
    title: "Premium web search",
    description: "Search the web and read pages that the default agent search can't find.",
    guide: "premium-web-search",
    icon: Globe,
  },
  youtubeTranscripts: {
    title: "YouTube",
    description: "Summarize and quote videos from transcripts that agents can't get on their own.",
    guide: "youtube",
    icon: SquarePlay,
  },
  xPosts: {
    title: "X",
    description: "Read posts and threads that agents can't open on their own. Just share the link.",
    guide: "x-posts",
    icon: AtSign,
  },
  openArtifacts: {
    title: "OpenArtifacts",
    description: "Publish a note as a web page to share with others.",
    guide: "openartifacts",
    icon: Share,
  },
  flagChatsWaitingOnYou: {
    title: "AI chat status",
    description: "Reads how each chat ends and marks the ones that need your attention.",
    guide: "ai-chat-status",
    icon: Flag,
  },
  aiBoostSearch: {
    title: "AI boost search",
    description: "Puts the most relevant notes first in Copilot search.",
    guide: "ai-boost",
    icon: Sparkle,
  },
  premiumModels: {
    title: "Premium models",
    description: "Copilot Plus Flash and more, no API keys needed.",
    guide: "premium-models",
    icon: Cpu,
  },
  copilotTeammates: {
    title: "Copilot Teammates",
    description: "An AI team that takes on tasks with you.",
    guide: "copilot-teammates",
    icon: Users,
  },
  connectors: {
    title: "Connectors",
    description: "Link agents to Notion, Linear, Jira and 30+ more apps.",
    guide: "connectors",
    icon: Plug,
  },
});

const TOOL_FEATURES: readonly PlusFeatureId[] = Object.freeze([
  "premiumWebSearch",
  "youtubeTranscripts",
  "xPosts",
  "openArtifacts",
]);
const CHAT_FEATURES: readonly PlusFeatureId[] = Object.freeze([
  "flagChatsWaitingOnYou",
  "aiBoostSearch",
]);
const PLAN_FEATURES: readonly PlusFeatureId[] = Object.freeze([
  "premiumModels",
  "copilotTeammates",
  "connectors",
]);

export type PlusFeatureControl =
  | {
      kind: "switch";
      checked: boolean;
      disabled: boolean;
      onCheckedChange: (checked: boolean) => void;
    }
  | { kind: "button"; label: string; disabled: boolean; onClick: () => void };

export interface PlusFeatureNote {
  text: string;
  action: { label: string; onClick: () => void };
}

export interface PlusFeaturesProps {
  licenseCard: React.ReactNode;
  license: LicenseStatus;
  toolsOnDesktopOnly: boolean;
  controls: Readonly<Record<PlusFeatureId, PlusFeatureControl>>;
  notes?: Readonly<Partial<Record<PlusFeatureId, PlusFeatureNote>>>;
}

const PLANS_URL = createProductUrl(PRODUCT_URLS.COPILOT_PRICING, "plus_settings");
const SHARED_DATA_URL =
  "https://docs.obsidiancopilot.com/copilot-plus-and-self-host/#what-each-plus-feature-shares";

interface PlusFeatureRowProps {
  id: PlusFeatureId;
  control?: PlusFeatureControl;
  note?: PlusFeatureNote;
}

function PlusFeatureRow({ id, control, note }: PlusFeatureRowProps) {
  const { title, description, guide, icon: Icon } = PLUS_FEATURES[id];
  const titleId = React.useId();
  const guideId = React.useId();
  return (
    <div
      className={cn(
        "tw-flex tw-border-0 tw-border-solid tw-py-4",
        control
          ? "tw-flex-col tw-items-start tw-justify-between tw-gap-4 sm:tw-flex-row sm:tw-items-center"
          : "tw-items-start tw-gap-3"
      )}
    >
      {!control && (
        <span
          data-testid="plus-feature-icon"
          className="tw-flex tw-size-8 tw-flex-none tw-items-center tw-justify-center tw-rounded-md tw-bg-interactive-accent-hsl/15 tw-text-accent"
        >
          <Icon className="tw-size-4" />
        </span>
      )}
      <div
        className={cn(
          "tw-group tw-relative tw-min-w-0 tw-space-y-1.5",
          control ? "tw-w-full sm:tw-w-[340px]" : "tw-flex-1"
        )}
      >
        <div id={titleId} className="tw-text-sm tw-font-medium tw-leading-4">
          {title}
        </div>
        <div className="tw-text-xs tw-text-muted">
          {description}{" "}
          <a
            id={guideId}
            aria-labelledby={`${titleId} ${guideId}`}
            href={`https://docs.obsidiancopilot.com/${guide}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-whitespace-nowrap tw-text-faint tw-no-underline after:tw-absolute after:tw-inset-0 after:tw-content-[''] hover:tw-no-underline group-hover:tw-text-accent"
          >
            Guide ↗
          </a>
        </div>
        {note && (
          <div className="tw-text-xs tw-text-muted">
            {note.text}{" "}
            <TextButton
              className="tw-relative tw-z-[1] tw-inline tw-text-xs tw-no-underline"
              onClick={note.action.onClick}
            >
              {note.action.label}
            </TextButton>
          </div>
        )}
      </div>
      {control?.kind === "switch" && (
        <SettingSwitch
          aria-labelledby={titleId}
          checked={control.checked}
          disabled={control.disabled}
          onCheckedChange={control.onCheckedChange}
        />
      )}
      {control?.kind === "button" && (
        <Button
          variant="secondary"
          size="sm"
          className="tw-h-[30px] tw-gap-1.5 tw-text-ui-small"
          disabled={control.disabled}
          onClick={control.onClick}
        >
          {control.label}
          <ChevronRight className="tw-size-3.5" />
        </Button>
      )}
    </div>
  );
}

export function PlusFeatures({
  licenseCard,
  license,
  toolsOnDesktopOnly,
  controls,
  notes,
}: PlusFeaturesProps) {
  const licensed = license === "active";
  const rows = (features: readonly PlusFeatureId[]) =>
    features.map((id) => (
      <PlusFeatureRow
        key={id}
        id={id}
        control={licensed ? controls[id] : undefined}
        note={licensed ? notes?.[id] : undefined}
      />
    ));
  const toolsHeading = "Tools Copilot can use";
  return (
    <div className="tw-space-y-4">
      {licenseCard}
      {toolsOnDesktopOnly ? (
        <div className="tw-space-y-2">
          <SettingSectionHeading>{toolsHeading}</SettingSectionHeading>
          <DesktopOnlySettingsPanel message="Agent tools are available on desktop." />
        </div>
      ) : (
        <SettingSection label={toolsHeading}>{rows(TOOL_FEATURES)}</SettingSection>
      )}
      <SettingSection label="Powered by Copilot AI">{rows(CHAT_FEATURES)}</SettingSection>
      <SettingSection label={licensed ? "Also in your plan" : "Also in Plus"}>
        {rows(PLAN_FEATURES)}
      </SettingSection>
      {/* Free and expired users get one plans line instead of a lock tag on every row. https://github.com/Brevilabs/obsidian-copilot-private/issues/1194 */}
      {!licensed && (
        <div className="tw-flex tw-items-center tw-gap-2 tw-px-2 tw-text-ui-small tw-text-muted">
          <Lock className="tw-size-3.5 tw-flex-none" />
          {license === "inactive"
            ? "Renew Copilot Plus to turn these back on. Your choices are kept."
            : "Everything on this tab comes with Copilot Plus."}
          <a
            href={PLANS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-whitespace-nowrap tw-font-medium tw-text-accent tw-no-underline hover:tw-underline"
          >
            See plans
          </a>
        </div>
      )}
      <p className="tw-m-0 tw-text-xs tw-text-muted">
        Copilot Plus features need to send some of your data to Copilot servers. We don&apos;t train
        on it, and we don&apos;t keep it, except for pages you publish.{" "}
        <a
          href={SHARED_DATA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-accent tw-no-underline hover:tw-underline"
        >
          See what each feature shares
        </a>
      </p>
    </div>
  );
}
