import { usePlugin } from "@/contexts/PluginContext";
import { useTab } from "@/contexts/TabContext";
import { hasSelfHostSearchKey } from "@/LLMProviders/selfHostServices";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import {
  useIsEntitlementVerificationPending,
  useIsSelfHostModeValid,
  useLicenseState,
} from "@/plusUtils";
import { updateSetting, useSettingsValue } from "@/settings/model";
import { PlusSettings } from "@/settings/v2/components/PlusSettings";
import {
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeatureNote,
} from "@/settings/v2/components/ui/PlusFeatures";
import { SEARCH_PROVIDER_CONFIGS } from "@/settings/v2/components/ui/SelfHostWebSearchSettings";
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
  const { setSelectedTab, showAgentModels } = useTab();
  const license = useLicenseState().status;
  const pending = useIsEntitlementVerificationPending();
  const customServicesOn = useIsSelfHostModeValid();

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

  // AI boost ranks what Miyo finds, so a switch that is on does nothing without Miyo and the row says so.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
  const boostNote: PlusFeatureNote | undefined =
    settings.aiBoostSearch && !shouldUseMiyo(settings)
      ? {
          text: "Needs Miyo, which isn't set up.",
          action: { label: "Set up Miyo", onClick: () => setSelectedTab("miyo") },
        }
      : undefined;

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
        premiumModels: action("Configure models", () => showAgentModels("opencode")),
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
      notes={boostNote && { aiBoostSearch: boostNote }}
      customServices={
        customServicesOn
          ? {
              searchProvider: hasSelfHostSearchKey()
                ? SEARCH_PROVIDER_CONFIGS[settings.selfHostSearchProvider].label
                : null,
              supadata: !!settings.supadataApiKey,
              onOpenSelfHost: () => setSelectedTab("selfhost"),
            }
          : undefined
      }
    />
  );
};
