import { CustomAgentsUpsellModal } from "@/agents/ui/CustomAgentsUpsell";
import { usePlugin } from "@/contexts/PluginContext";
import { useTab } from "@/contexts/TabContext";
import {
  navigateToPlusPage,
  useIsEntitlementVerificationPending,
  useLicenseState,
} from "@/plusUtils";
import { updateSetting, useSettingsValue } from "@/settings/model";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import {
  PLUS_FEATURES,
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
} from "@/settings/v2/components/ui/PlusFeatures";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import React from "react";

type PlusSwitchSetting = Extract<
  PlusFeatureId,
  | "premiumWebSearch"
  | "youtubeTranscripts"
  | "xPosts"
  | "openArtifacts"
  | "flagChatsWaitingOnYou"
  | "aiBoostSearch"
>;

const LOCKED: PlusFeatureControl = Object.freeze({ kind: "locked" });

export const PlusTab: React.FC = () => {
  const plugin = usePlugin();
  const settings = useSettingsValue();
  const { setSelectedTab } = useTab();
  const licensed = useLicenseState().status === "active";
  const pending = useIsEntitlementVerificationPending();

  const toggle = (setting: PlusSwitchSetting): PlusFeatureControl =>
    licensed
      ? {
          kind: "switch",
          checked: settings[setting],
          disabled: pending,
          onCheckedChange: (checked) => updateSetting(setting, checked),
        }
      : LOCKED;
  const action = (label: string, onClick: () => void, unavailable = false): PlusFeatureControl =>
    licensed ? { kind: "button", label, disabled: pending || unavailable, onClick } : LOCKED;
  const { openNewTeammate } = plugin;

  return (
    <PlusFeatures
      licenseCard={<PlusSettings />}
      licensed={licensed}
      toolsOnDesktopOnly={!isDesktopRuntime()}
      controls={{
        premiumWebSearch: toggle("premiumWebSearch"),
        youtubeTranscripts: toggle("youtubeTranscripts"),
        xPosts: toggle("xPosts"),
        openArtifacts: toggle("openArtifacts"),
        flagChatsWaitingOnYou: toggle("flagChatsWaitingOnYou"),
        aiBoostSearch: toggle("aiBoostSearch"),
        premiumModels: action("Configure models", () => setSelectedTab("basic")),
        copilotTeammates: action(
          "Create a teammate",
          () => {
            (plugin.app as unknown as { setting: { close: () => void } }).setting.close();
            void openNewTeammate?.();
          },
          // Teammates load only with desktop agent chats; elsewhere the button would close settings and open nothing.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
          !openNewTeammate
        ),
        connectors: action("Open Connectors", () => setSelectedTab("connectors")),
      }}
      onUpgrade={(feature) => {
        // Copilot Teammates already has its own upgrade dialog with a video, so its tag opens that instead of pricing.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
        if (feature === "copilotTeammates") {
          new CustomAgentsUpsellModal(plugin.app, "plus_settings").open();
        } else {
          navigateToPlusPage("plus_settings", PLUS_FEATURES[feature].guide);
        }
      }}
    />
  );
};
