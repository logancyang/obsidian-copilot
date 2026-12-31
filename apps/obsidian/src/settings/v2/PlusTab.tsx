import { usePlugin } from "@/contexts/PluginContext";
import { useTab } from "@/contexts/TabContext";
import { hasSelfHostSearchKey } from "@/LLMProviders/selfHostServices";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { BOOST_KEY } from "@/miyo/searchBoost/access";
import {
  useIsEntitlementVerificationPending,
  useLicenseState,
  useVerifiedFeature,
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
  const selfHostGrant = useVerifiedFeature("self_host");
  const closeSettings = () =>
    (plugin.app as unknown as { setting: { close: () => void } }).setting.close();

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

  // The Plus switch only allows AI boost; it still needs Miyo and each device's own yes, so the row says which is missing.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1194
  let boostNote: PlusFeatureNote | undefined;
  if (settings.aiBoostSearch && !shouldUseMiyo(settings)) {
    boostNote = {
      text: "Needs Miyo, which isn't set up.",
      action: { label: "Set up Miyo", onClick: () => setSelectedTab("miyo") },
    };
  } else if (settings.aiBoostSearch && plugin.app.loadLocalStorage(BOOST_KEY) !== true) {
    boostNote = {
      text: "Off on this device until you say yes in Copilot search.",
      action: {
        label: "Open Copilot search",
        onClick: () => {
          closeSettings();
          void plugin.openCopilotSearch("notes");
        },
      },
    };
  }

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
            closeSettings();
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
        settings.enableSelfHostMode && selfHostGrant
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
