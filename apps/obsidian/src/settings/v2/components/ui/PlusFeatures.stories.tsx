import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import {
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeaturesProps,
} from "./PlusFeatures";
import { InactiveLicenseCard } from "./InactiveLicenseCard";
import { LicenseStatusBar } from "./LicenseStatusBar";
import { PlusUpsell } from "./PlusUpsell";

const on = (checked = true, disabled = false): PlusFeatureControl => ({
  kind: "switch",
  checked,
  disabled,
  onCheckedChange: () => {},
});
const button = (label: string, disabled = false): PlusFeatureControl => ({
  kind: "button",
  label,
  disabled,
  onClick: () => {},
});
const LICENSED: Record<PlusFeatureId, PlusFeatureControl> = {
  premiumWebSearch: on(),
  youtubeTranscripts: on(),
  xPosts: on(),
  openArtifacts: on(),
  flagChatsWaitingOnYou: on(),
  aiBoostSearch: on(),
  premiumModels: button("Configure models"),
  copilotTeammates: button("Create a teammate"),
  connectors: button("Open Connectors"),
};

const disabled = Object.fromEntries(
  Object.entries(LICENSED).map(([id, control]) => [id, { ...control, disabled: true }])
) as Record<PlusFeatureId, PlusFeatureControl>;

const statusBar = (
  <LicenseStatusBar
    planLabel="plus"
    usage={[
      { id: "five_hour", label: "5h", percent: 12 },
      { id: "weekly", label: "Weekly", percent: 34 },
    ]}
    onRemove={() => {}}
  />
);

const meta = {
  title: "Settings/Plus Features",
  component: PlusFeatures,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: {
    licenseCard: statusBar,
    license: "active",
    toolsOnDesktopOnly: false,
    controls: LICENSED,
  },
} satisfies Meta<PlusFeaturesProps>;
export default meta;

export const Licensed: StoryObj<PlusFeaturesProps> = {};

export const SomeTurnedOff: StoryObj<PlusFeaturesProps> = {
  args: { controls: { ...LICENSED, youtubeTranscripts: on(false), openArtifacts: on(false) } },
};

export const LicenseBeingChecked: StoryObj<PlusFeaturesProps> = {
  args: { controls: { ...disabled, youtubeTranscripts: on(false, true) } },
};

export const Free: StoryObj<PlusFeaturesProps> = {
  args: {
    licenseCard: <PlusUpsell onSeePlans={() => {}} onEnterKey={() => {}} />,
    license: "none",
  },
};

export const Expired: StoryObj<PlusFeaturesProps> = {
  args: {
    licenseCard: (
      <InactiveLicenseCard onEnterKey={() => {}} onRenew={() => {}} onRemove={() => {}} />
    ),
    license: "inactive",
    controls: { ...disabled, youtubeTranscripts: on(false, true) },
  },
};

export const Mobile: StoryObj<PlusFeaturesProps> = {
  args: {
    toolsOnDesktopOnly: true,
    controls: { ...LICENSED, copilotTeammates: button("Create a teammate", true) },
  },
};

export const MiyoNotSetUp: StoryObj<PlusFeaturesProps> = {
  args: {
    notes: {
      aiBoostSearch: {
        text: "Needs Miyo, which isn't set up.",
        action: { label: "Set up Miyo", onClick: () => {} },
      },
    },
  },
};
