import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import {
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeaturesProps,
} from "./PlusFeatures";
import { PlusLicenseCard } from "./PlusLicenseCard";
import { PlusUpsell } from "./PlusUpsell";

const keyField = (
  <div className="tw-flex tw-items-center tw-gap-2">
    <PasswordInput className="tw-w-full" value="plus-license-key-0000" />
    <Button>Apply</Button>
  </div>
);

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
const LOCKED: PlusFeatureControl = { kind: "locked" };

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

const FREE: Record<PlusFeatureId, PlusFeatureControl> = {
  premiumWebSearch: LOCKED,
  youtubeTranscripts: LOCKED,
  xPosts: LOCKED,
  openArtifacts: LOCKED,
  flagChatsWaitingOnYou: LOCKED,
  aiBoostSearch: LOCKED,
  premiumModels: LOCKED,
  copilotTeammates: LOCKED,
  connectors: LOCKED,
};

const upsell = (hasInactiveKey: boolean) => (
  <PlusUpsell
    hasInactiveKey={hasInactiveKey}
    isCheckingKey={false}
    onSeePlans={() => {}}
    keyField={keyField}
  />
);

const meta = {
  title: "Settings/Plus Features",
  component: PlusFeatures,
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
  args: {
    licenseCard: <PlusLicenseCard planLabel="plus" keyField={keyField} />,
    licensed: true,
    toolsOnDesktopOnly: false,
    controls: LICENSED,
    onUpgrade: () => {},
  },
} satisfies Meta<PlusFeaturesProps>;
export default meta;

export const Licensed: StoryObj<PlusFeaturesProps> = {};

export const SomeTurnedOff: StoryObj<PlusFeaturesProps> = {
  args: { controls: { ...LICENSED, youtubeTranscripts: on(false), openArtifacts: on(false) } },
};

export const LicenseBeingChecked: StoryObj<PlusFeaturesProps> = {
  args: {
    licenseCard: <PlusLicenseCard keyField={keyField} />,
    controls: {
      ...LICENSED,
      premiumWebSearch: on(true, true),
      youtubeTranscripts: on(false, true),
      xPosts: on(true, true),
      openArtifacts: on(true, true),
      flagChatsWaitingOnYou: on(true, true),
      aiBoostSearch: on(true, true),
      premiumModels: button("Configure models", true),
      copilotTeammates: button("Create a teammate", true),
      connectors: button("Open Connectors", true),
    },
  },
};

export const Free: StoryObj<PlusFeaturesProps> = {
  args: { licenseCard: upsell(false), licensed: false, controls: FREE },
};

export const Expired: StoryObj<PlusFeaturesProps> = {
  args: { licenseCard: upsell(true), licensed: false, controls: FREE },
};

export const Mobile: StoryObj<PlusFeaturesProps> = {
  args: { toolsOnDesktopOnly: true },
};

export const PlanWithoutConnectors: StoryObj<PlusFeaturesProps> = {
  args: { controls: { ...LICENSED, connectors: { kind: "notInPlan" } } },
};

export const CustomServices: StoryObj<PlusFeaturesProps> = {
  args: {
    licenseCard: <PlusLicenseCard planLabel="Lifetime" keyField={keyField} />,
    customServices: { searchProvider: "Firecrawl", supadata: true, onOpenSelfHost: () => {} },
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

export const BoostNotAllowedOnThisDevice: StoryObj<PlusFeaturesProps> = {
  args: {
    notes: {
      aiBoostSearch: {
        text: "Off on this device until you say yes in Copilot search.",
        action: { label: "Open Copilot search", onClick: () => {} },
      },
    },
  },
};
