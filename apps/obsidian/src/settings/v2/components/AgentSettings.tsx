import {
  AgentBackendHeader,
  AgentDefaultModelSetting,
  backendDisplayOrder,
  backendNeedsSelfHostWarning,
  useBackendInstallState,
  useBackendAuthState,
  useManagedInstallActionState,
  type BackendDescriptor,
} from "@/agentMode";
import { Button } from "@/components/ui/button";
import { SettingItem } from "@/components/ui/setting-item";
import { playNotificationSound } from "@/utils/notificationSound";
import {
  NOTIFICATION_SOUND_OPTIONS,
  isNotificationSoundId,
} from "@/utils/notificationSoundCatalog";
import { SettingSection } from "@/components/ui/setting-section";
import {
  SettingTabStrip,
  TabContent,
  type TabItem as TabItemType,
} from "@/components/ui/setting-tabs";
import { usePlugin } from "@/contexts/PluginContext";
import { logError } from "@/logger";
import { setSettings, useSettingsValue } from "@/settings/model";
import { formatBinaryPathForDisplay } from "@/utils/binaryPath";
import { AlertTriangle, MessageCircle } from "lucide-react";
import React from "react";
import { QuickChatPanel } from "./QuickChatPanel";
import { ConfiguredModelEnableList } from "./ConfiguredModelEnableList";
import { AgentNotificationSoundSettings } from "./ui/AgentNotificationSoundSettings";
import { AutoArchiveChatsSettings } from "./ui/AutoArchiveChatsSettings";
import { ApprovedRulesPage } from "./ui/ApprovedRulesPage";
import { getVaultBase } from "@/utils/vaultPath";
import { getScrollableParent } from "@/utils/dom/scrollableParent";
import { useSettingsSubPage } from "@/settings/v2/SettingsSubPage";

const QUICK_CHAT_TAB_ID = "quickchat";

export const AgentSettings: React.FC = () => {
  const settings = useSettingsValue();
  const plugin = usePlugin();
  const [selectedTab, setSelectedTab] = React.useState<string>(() => backendDisplayOrder()[0].id);
  const { homeLayout } = plugin;
  const newHome = React.useSyncExternalStore(homeLayout.subscribe, homeLayout.isNewHome);
  const tabStripRef = React.useRef<HTMLDivElement>(null);
  const pendingAnchorTop = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    const strip = tabStripRef.current;
    if (!strip || pendingAnchorTop.current === null) return;
    const scroller = getScrollableParent(strip);
    if (scroller) {
      const delta = strip.getBoundingClientRect().top - pendingAnchorTop.current;
      if (delta !== 0) scroller.scrollTop += delta;
    }
    pendingAnchorTop.current = null;
  }, [selectedTab]);

  const handleSelectTab = React.useCallback((id: string) => {
    pendingAnchorTop.current = tabStripRef.current?.getBoundingClientRect().top ?? null;
    setSelectedTab(id);
  }, []);

  const orderedDescriptors = backendDisplayOrder();

  const tabs: TabItemType[] = [
    ...orderedDescriptors.map((d) => ({
      id: d.id,
      icon: <d.Icon className="tw-size-4" />,
      label: d.displayName,
    })),
    { id: QUICK_CHAT_TAB_ID, icon: <MessageCircle className="tw-size-4" />, label: "Quick Chat" },
  ];

  const selectedTabId = tabs.some((tab) => tab.id === selectedTab) ? selectedTab : tabs[0].id;

  const activeBackendValue = orderedDescriptors.some(
    (d) => d.id === settings.agentMode.activeBackend
  )
    ? settings.agentMode.activeBackend
    : orderedDescriptors[0].id;

  return (
    <section className="tw-space-y-4">
      <SettingSection label="Agents">
        <SettingItem
          type="select"
          title="Default agent"
          description="The agent new chats start with. Picking another agent's model in a chat also changes this."
          value={activeBackendValue}
          onChange={(value) =>
            setSettings((cur) => ({ agentMode: { ...cur.agentMode, activeBackend: value } }))
          }
          options={orderedDescriptors.map((d) => ({ label: d.displayName, value: d.id }))}
        />
        <AgentNotificationSoundSettings
          enabled={settings.agentMode.notificationSound}
          onEnabledChange={(enabled) =>
            setSettings((cur) => ({ agentMode: { ...cur.agentMode, notificationSound: enabled } }))
          }
          onSoundChange={(value) => {
            if (!isNotificationSoundId(value)) return;
            setSettings((cur) => ({
              agentMode: { ...cur.agentMode, notificationSoundId: value },
            }));
            playNotificationSound(value);
          }}
          soundId={settings.agentMode.notificationSoundId}
          soundOptions={NOTIFICATION_SOUND_OPTIONS}
        />
        {/* Only the new home archives chats for their age, so only it offers the choice.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1135 */}
        {newHome && (
          <AutoArchiveChatsSettings
            enabled={settings.agentMode.autoArchiveChats}
            onEnabledChange={(enabled) =>
              setSettings((cur) => ({ agentMode: { ...cur.agentMode, autoArchiveChats: enabled } }))
            }
            hours={settings.agentMode.autoArchiveHours}
            onHoursChange={(hours) =>
              setSettings((cur) => ({ agentMode: { ...cur.agentMode, autoArchiveHours: hours } }))
            }
          />
        )}
      </SettingSection>

      <div className="tw-flex tw-flex-col">
        <div ref={tabStripRef}>
          <SettingTabStrip
            tabs={tabs}
            selectedId={selectedTabId}
            onSelect={handleSelectTab}
            variant="inline"
          />
        </div>

        {orderedDescriptors.map((descriptor) => (
          <TabContent
            key={descriptor.id}
            id={descriptor.id}
            isSelected={selectedTabId === descriptor.id}
            variant="inline"
          >
            <BackendPanel descriptor={descriptor} plugin={plugin} />
          </TabContent>
        ))}
        <TabContent
          id={QUICK_CHAT_TAB_ID}
          isSelected={selectedTabId === QUICK_CHAT_TAB_ID}
          variant="inline"
        >
          <QuickChatPanel />
        </TabContent>
      </div>
    </section>
  );
};

const BackendPanel: React.FC<{
  descriptor: BackendDescriptor;
  plugin: ReturnType<typeof usePlugin>;
}> = ({ descriptor, plugin }) => {
  const settings = useSettingsValue();
  const Panel = descriptor.SettingsPanel;
  const manager = plugin.agentSessionManager;

  const installState = useBackendInstallState(descriptor);
  const managedInstall = useManagedInstallActionState(descriptor, plugin);
  const auth = useBackendAuthState(descriptor);
  const resolvedPath = descriptor.getResolvedBinaryPath?.(settings) ?? null;
  const approvedRules = descriptor.approvedRules;
  const subPage = useSettingsSubPage();

  React.useEffect(() => {
    if (!manager) return;
    if (installState.kind !== "ready") return;
    if (manager.getCachedModelCatalog(descriptor.id)) return;
    manager
      .preloadModels(descriptor.id)
      .catch((e) => logError(`[AgentMode] preload ${descriptor.id} failed`, e));
  }, [manager, descriptor.id, installState.kind]);

  const showCloudWarning = backendNeedsSelfHostWarning(descriptor, settings);

  return (
    <div className="tw-space-y-3">
      {showCloudWarning && (
        <div className="tw-flex tw-items-start tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-2.5 tw-text-xs tw-text-normal tw-bg-warning/10 tw-border-warning/40">
          <AlertTriangle className="tw-mt-0.5 tw-size-4 tw-shrink-0 tw-text-warning" />
          <div className="tw-leading-relaxed">
            <span className="tw-font-semibold">Cloud service.</span> Self-Host Mode is on, but{" "}
            {descriptor.displayName} runs in the cloud — your prompts leave your machine for a third
            party. It stays available; use it only if you're comfortable with that.
          </div>
        </div>
      )}
      <SettingSection>
        <AgentBackendHeader
          displayName={descriptor.displayName}
          Icon={descriptor.Icon}
          installState={installState}
          authStatus={descriptor.auth ? auth.status : undefined}
          managedInstall={managedInstall}
          resolvedPath={resolvedPath ? formatBinaryPathForDisplay(resolvedPath) : null}
          onConfigure={() => descriptor.openInstallUI(plugin.app, plugin.manifest)}
          destination={descriptor.dataDestination?.(settings, getVaultBase(plugin.app))}
        />

        {installState.kind === "ready" && manager && (
          <AgentDefaultModelSetting descriptor={descriptor} manager={manager} />
        )}

        {installState.kind === "ready" && (
          <div className="tw-py-4">
            <ConfiguredModelEnableList descriptor={descriptor} />
          </div>
        )}

        {Panel && <Panel app={plugin.app} manifest={plugin.manifest} />}

        {/* Only agents whose backend can read and remove its saved rules offer the page.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/865 */}
        {approvedRules && (
          <SettingItem
            type="custom"
            title="Approved rules"
            description={`Actions ${descriptor.displayName} may take without asking, saved when you chose an “always” option.`}
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                subPage.open(
                  <ApprovedRulesPage
                    agentName={descriptor.displayName}
                    store={approvedRules}
                    app={plugin.app}
                    onBack={subPage.close}
                  />
                )
              }
            >
              Edit approved rules
            </Button>
          </SettingItem>
        )}
      </SettingSection>
    </div>
  );
};
