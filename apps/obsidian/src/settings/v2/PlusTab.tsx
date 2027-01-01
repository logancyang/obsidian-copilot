import { usePlugin } from "@/contexts/PluginContext";
import { useTab } from "@/contexts/TabContext";
import { useIsEntitlementVerificationPending, useLicenseState } from "@/plusUtils";
import { updateSetting, useSettingsValue } from "@/settings/model";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import {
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

export const PlusTab: React.FC = () => {
  const plugin = usePlugin();
  const settings = useSettingsValue();
  const { setSelectedTab } = useTab();
  const license = useLicenseState().status;
  const pending = useIsEntitlementVerificationPending();

  const toggle = (setting: PlusSwitchSetting): PlusFeatureControl => ({
    kind: "switch",
    checked: settings[setting],
    disabled: pending,
    onCheckedChange: (checked) => updateSetting(setting, checked),
  });
  const action = (label: string, onClick: () => void, unavailable = false): PlusFeatureControl => ({
    kind: "button",
    label,
    disabled: pending || unavailable,
    onClick,
  });
  const { openNewTeammate } = plugin;

  return (
    <PlusFeatures
      licenseCard={<PlusSettings />}
      license={license}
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
    />
  );
};
