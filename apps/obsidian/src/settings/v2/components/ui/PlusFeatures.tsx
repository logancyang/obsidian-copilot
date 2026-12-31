import { Button, TextButton } from "@/components/ui/button";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingSection } from "@/components/ui/setting-section";
import { SettingSwitch } from "@/components/ui/setting-switch";
import { DesktopOnlySettingsPanel } from "@/settings/v2/components/DesktopOnlySettingsPanel";
import { ChevronRight, Lock } from "lucide-react";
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
}

export const PLUS_FEATURES: Readonly<Record<PlusFeatureId, PlusFeature>> = Object.freeze({
  premiumWebSearch: {
    title: "Premium web search",
    description: "Search the web and read pages, with sources.",
    guide: "premium-web-search",
  },
  youtubeTranscripts: {
    title: "YouTube",
    description: "Read a video's transcript to summarize or quote it.",
    guide: "youtube",
  },
  xPosts: {
    title: "X",
    description: "Read posts and threads from links you share.",
    guide: "x-posts",
  },
  openArtifacts: {
    title: "OpenArtifacts",
    description:
      "Publish a note as a web page and share the link, from a chat or the Publish command.",
    guide: "openartifacts",
  },
  flagChatsWaitingOnYou: {
    title: "Flag chats waiting on you",
    description:
      "Show a chat with the ones that need you when its last reply asks you something. The end of each reply is sent to Brevilabs to check.",
    guide: "waiting-on-you",
  },
  aiBoostSearch: {
    title: "AI boost search",
    description:
      "Put the most relevant notes first in Copilot search. Asks before it sends your first search to Brevilabs on each device.",
    guide: "ai-boost",
  },
  premiumModels: {
    title: "Premium models",
    description: "Copilot Plus Flash and more, with no API keys to set up.",
    guide: "premium-models",
  },
  copilotTeammates: {
    title: "Copilot Teammates",
    description: "An AI team that takes on tasks with you.",
    guide: "copilot-teammates",
  },
  connectors: {
    title: "Connectors",
    description: "Link agents to Notion, Linear, Jira and 30+ more apps.",
    guide: "connectors",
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
  | { kind: "locked" }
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
  licensed: boolean;
  toolsOnDesktopOnly: boolean;
  controls: Readonly<Record<PlusFeatureId, PlusFeatureControl>>;
  notes?: Readonly<Partial<Record<PlusFeatureId, PlusFeatureNote>>>;
  customServices?: CustomServices;
  onUpgrade: (feature: PlusFeatureId) => void;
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

interface UpgradeTagProps {
  label: string;
  onClick: () => void;
}

function UpgradeTag({ label, onClick }: UpgradeTagProps) {
  return (
    <Button
      variant="secondary"
      size="sm"
      className="tw-h-[22px] tw-gap-1 tw-rounded-full tw-px-2 tw-text-muted tw-shadow-none"
      onClick={onClick}
    >
      <Lock className="tw-size-3" />
      {label}
    </Button>
  );
}

interface PlusFeatureRowProps {
  id: PlusFeatureId;
  control: PlusFeatureControl;
  note?: PlusFeatureNote;
  onUpgrade: (feature: PlusFeatureId) => void;
}

function PlusFeatureRow({ id, control, note, onUpgrade }: PlusFeatureRowProps) {
  const { title, description, guide } = PLUS_FEATURES[id];
  const shownNote = control.kind === "notInPlan" ? NOT_IN_PLAN : note;
  return (
    <SettingItem
      type="custom"
      className="tw-border-0 tw-border-solid sm:[&>div:first-child]:tw-w-[340px]"
      title={title}
      description={
        <>
          {description}{" "}
          <a
            href={`https://docs.obsidiancopilot.com/${guide}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-whitespace-nowrap tw-text-accent tw-no-underline hover:tw-underline"
          >
            Guide ↗
          </a>
          {shownNote && (
            <div className="tw-mt-1.5">
              {shownNote.text}
              {shownNote.action && (
                <>
                  {" "}
                  <TextButton
                    className="tw-inline tw-text-xs tw-no-underline"
                    onClick={shownNote.action.onClick}
                  >
                    {shownNote.action.label}
                  </TextButton>
                </>
              )}
            </div>
          )}
        </>
      }
    >
      {control.kind === "switch" && (
        <SettingSwitch
          checked={control.checked}
          disabled={control.disabled}
          onCheckedChange={control.onCheckedChange}
        />
      )}
      {control.kind === "button" && (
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
      {control.kind === "locked" && <UpgradeTag label="Plus" onClick={() => onUpgrade(id)} />}
      {control.kind === "notInPlan" && <UpgradeTag label="Upgrade" onClick={() => onUpgrade(id)} />}
    </SettingItem>
  );
}

export function PlusFeatures({
  licenseCard,
  licensed,
  toolsOnDesktopOnly,
  controls,
  notes,
  customServices,
  onUpgrade,
}: PlusFeaturesProps) {
  const rows = (features: readonly PlusFeatureId[]) =>
    features.map((id) => (
      <PlusFeatureRow
        key={id}
        id={id}
        control={controls[id]}
        note={notes?.[id]}
        onUpgrade={onUpgrade}
      />
    ));
  const toolsHeading = "Tools your agents can use";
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
            <>
              They run inside Copilot, so they work the same in OpenCode, Claude and Codex chats.
              {customServices && (
                <>
                  <br />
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
              )}
            </>
          }
        >
          {rows(TOOL_FEATURES)}
        </SettingSection>
      )}
      <SettingSection label="Copilot Chat and search">{rows(CHAT_FEATURES)}</SettingSection>
      <SettingSection label={licensed ? "Also in your plan" : "Also in Plus"}>
        {rows(PLAN_FEATURES)}
      </SettingSection>
    </div>
  );
}
