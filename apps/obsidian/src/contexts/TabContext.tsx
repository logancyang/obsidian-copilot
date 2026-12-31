import type { CopilotSettingsTabId } from "@/settings/settingsTabs";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

interface TabContextType {
  selectedTab: CopilotSettingsTabId;
  setSelectedTab: (tab: CopilotSettingsTabId) => void;
  agentModelsRequest: string | null;
  showAgentModels: (agentId: string) => void;
  clearAgentModelsRequest: () => void;
}

const TabContext = createContext<TabContextType | undefined>(undefined);

interface TabProviderProps {
  children: React.ReactNode;
  initialTab?: CopilotSettingsTabId;
}

export const TabProvider: React.FC<TabProviderProps> = ({ children, initialTab = "basic" }) => {
  const [selectedTab, setSelectedTab] = useState<CopilotSettingsTabId>(initialTab);
  const [agentModelsRequest, setAgentModelsRequest] = useState<string | null>(null);
  const showAgentModels = useCallback((agentId: string) => {
    setAgentModelsRequest(agentId);
    setSelectedTab("basic");
  }, []);
  const clearAgentModelsRequest = useCallback(() => setAgentModelsRequest(null), []);

  const value = useMemo(
    () => ({
      selectedTab,
      setSelectedTab,
      agentModelsRequest,
      showAgentModels,
      clearAgentModelsRequest,
    }),
    [selectedTab, agentModelsRequest, showAgentModels, clearAgentModelsRequest]
  );

  return <TabContext.Provider value={value}>{children}</TabContext.Provider>;
};

export const useTab = () => {
  const context = useContext(TabContext);
  if (context === undefined) {
    throw new Error("useTab must be used within a TabProvider");
  }
  return context;
};
