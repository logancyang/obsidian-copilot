import { Button, TextButton } from "@/components/ui/button";
import { SettingSection } from "@/components/ui/setting-section";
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
  Users,
  Youtube,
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
    description: "Search the web and read pages, with sources.",
    guide: "premium-web-search",
    icon: Globe,
  },
  youtubeTranscripts: {
    title: "YouTube",
    description: "Read a video's transcript to summarize or quote it.",
    guide: "youtube",
    icon: Youtube,
  },
  xPosts: {
    title: "X",
    description: "Read posts and threads from links you share.",
    guide: "x-posts",
    icon: AtSign,
  },
  openArtifacts: {
    title: "OpenArtifacts",
    description:
      "Publish a note as a web page and share the link, from a chat or the Publish command.",
    guide: "openartifacts",
    icon: Share,
  },
  flagChatsWaitingOnYou: {
    title: "Flag chats waiting on you",
    description:
      "Show a chat with the ones that need you when its last reply asks you something. The end of each reply is sent to Brevilabs to check.",
    guide: "waiting-on-you",
    icon: Flag,
  },
  aiBoostSearch: {
    title: "AI boost search",
    description:
      "Put the most relevant notes first in Copilot search. Asks before it sends your first search to Brevilabs on each device.",
    guide: "ai-boost",
    icon: Sparkle,
  },
  premiumModels: {
    title: "Premium models",
    description: "Copilot Plus Flash and more, with no API keys to set up.",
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
  | { kind: "button"; label: string; disabled: boolean; onClick: () => void }
  | { kind: "notInPlan" };

export interface PlusFeatureNote {
  text: string;
  action?: { label: string; onClick: () => void };
}

export interface CustomServices {
  searchProvider: string | null;
  supadata: boolean;
  onOpenSelfHost: () => void;
}

export interface PlusFeaturesProps {
  licenseCard: React.ReactNode;
  license: LicenseStatus;
  toolsOnDesktopOnly: boolean;
  controls: Readonly<Record<PlusFeatureId, PlusFeatureControl>>;
  notes?: Readonly<Partial<Record<PlusFeatureId, PlusFeatureNote>>>;
  customServices?: CustomServices;
}

const NOT_IN_PLAN: PlusFeatureNote = Object.freeze({ text: "Not in your current plan." });

const listJoin = (items: readonly string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0];

export function customServicesLine(searchProvider: string | null, supadata: boolean): string {
  const keys = [
    ...(searchProvider ? [`web search uses your ${searchProvider} key`] : []),
    ...(supadata
      ? [searchProvider ? "YouTube your Supadata key" : "YouTube uses your Supadata key"]
      : []),
  ];
  const viaBrevilabs = [
    ...(searchProvider ? [] : ["web search"]),
    ...(supadata ? [] : ["YouTube"]),
    "X",
  ];
  return `Custom services are on${keys.length > 0 ? `: ${keys.join(" and ")}` : ""}. Reading a page isn't available with custom services, and ${listJoin(viaBrevilabs)} still ${viaBrevilabs.length > 1 ? "go" : "goes"} through Brevilabs.`;
}

const PLANS_URL = createProductUrl(
  PRODUCT_URLS.COPILOT_PRICING,
  "plus_settings",
  "plus_tab_footer"
);

interface PlusFeatureRowProps {
  id: PlusFeatureId;
  control?: PlusFeatureControl;
  note?: PlusFeatureNote;
}

function PlusFeatureRow({ id, control, note }: PlusFeatureRowProps) {
  const { title, description, guide, icon: Icon } = PLUS_FEATURES[id];
  const titleId = React.useId();
  const guideId = React.useId();
  const shownNote = control?.kind === "notInPlan" ? NOT_IN_PLAN : note;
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
          className="tw-flex tw-size-8 tw-flex-none tw-items-center tw-justify-center tw-rounded-lg tw-bg-interactive-accent-hsl/15 tw-text-accent"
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
        <div id={titleId} className="tw-text-sm tw-font-medium tw-leading-none">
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
            className="tw-whitespace-nowrap tw-text-faint tw-no-underline after:tw-absolute after:tw-inset-0 after:tw-content-[''] group-hover:tw-text-accent"
          >
            Guide ↗
          </a>
        </div>
        {shownNote && (
          <div className="tw-text-xs tw-text-muted">
            {shownNote.text}
            {shownNote.action && (
              <>
                {" "}
                <TextButton
                  className="tw-relative tw-z-[1] tw-inline tw-text-xs tw-no-underline"
                  onClick={shownNote.action.onClick}
                >
                  {shownNote.action.label}
                </TextButton>
              </>
            )}
          </div>
        )}
      </div>
      {control?.kind === "switch" && (
        <SettingSwitch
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
          <ChevronRight className="tw-size-4" />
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
  customServices,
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
          <div className="tw-text-xs tw-font-semibold tw-text-muted">{toolsHeading}</div>
          <DesktopOnlySettingsPanel message="Agent tools are available on desktop." />
        </div>
      ) : (
        <SettingSection
          label={toolsHeading}
          description={
            customServices && (
              <>
                <span className="tw-text-normal">
                  {customServicesLine(customServices.searchProvider, customServices.supadata)}
                </span>{" "}
                <TextButton
                  className="tw-inline tw-text-xs tw-no-underline"
                  onClick={customServices.onOpenSelfHost}
                >
                  Self-Host
                </TextButton>
              </>
            )
          }
        >
          {rows(TOOL_FEATURES)}
        </SettingSection>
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
    </div>
  );
}
