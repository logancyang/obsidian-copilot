import {
  AgentChatView,
  type AgentChatViewControls,
  type AgentChatViewProps,
} from "@/agentMode/ui/AgentChatView";
import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import {
  useAgentHistoryControls,
  type AgentHistoryControls,
} from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { ChatInputProvider } from "@/context/ChatInputContext";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import React, { useState } from "react";

type Manager = AgentChatViewProps["manager"];
type CustomAgents = AgentChatViewProps["customAgents"];
type Teammates = AgentChatViewProps["teammates"];

// The chat UI never imports a feature, so the app hands the new home its teammates and the release update:
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
export interface CopilotHomeFeatures {
  CustomAgentsProvider: React.Provider<CustomAgents>;
  useTeammates: (
    manager: Manager,
    store: CustomAgents,
    chat: { sessionId: string; chatInputId: string; isLanding: boolean }
  ) => Teammates;
  useProfile: (options: {
    manager: Manager;
    store: CustomAgents;
    hiddenChats: AgentChatViewProps["hiddenAgentChats"];
    manifest: AgentChatViewProps["plugin"]["manifest"];
    sessionId: string;
    chatInputId: string;
    isLanding: boolean;
    teammates: Teammates;
    history: AgentHistoryControls;
  }) => { open: (slug: string) => void; cover: (chat: React.ReactNode) => React.ReactNode };
  ReleaseUpdate: React.ComponentType<{ currentVersion: string; visible: boolean }>;
  // A chat reopened in a project keeps the project's sources folder and context before the home can show the project:
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  useProject: (projectId: string) => {
    project: AgentChatViewProps["project"];
    folderPath: string | undefined;
  };
}

type CopilotHomeProps = Pick<
  AgentChatViewProps,
  | "backend"
  | "sessionId"
  | "chatInputId"
  | "manager"
  | "plugin"
  | "customAgents"
  | "hiddenAgentChats"
  | "onSaveChat"
  | "updateUserMessageHistory"
> & { features: CopilotHomeFeatures };

const NO_HISTORY_CONTROLS: AgentChatViewControls = Object.freeze({});
const EMPTY_HOME = <div className="tw-min-h-0 tw-flex-1" />;

function CopilotHomeInternal({
  backend,
  sessionId,
  chatInputId,
  manager,
  plugin,
  customAgents,
  hiddenAgentChats,
  onSaveChat,
  updateUserMessageHistory,
  features: { useTeammates, useProfile, ReleaseUpdate, useProject },
}: CopilotHomeProps) {
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const isLanding = !manager.getActiveSession()?.hasUserVisibleMessages();
  const projectId = manager.getActiveProjectId();
  const project = useProject(projectId);
  const history = useAgentHistoryControls(manager, plugin, projectId);
  const teammates = useTeammates(manager, customAgents, { sessionId, chatInputId, isLanding });
  const profile = useProfile({
    manager,
    store: customAgents,
    hiddenChats: hiddenAgentChats,
    manifest: plugin.manifest,
    sessionId,
    chatInputId,
    isLanding,
    teammates,
    history,
  });

  return (
    <CopilotHomeFrame
      showTopLine={isLanding}
      rootRef={setRootEl}
      onOpenCopilotSearch={safeAsyncHandler(() => plugin.openCopilotSearch())}
      onOpenSettings={(ownerWindow) => plugin.openCopilotSettings(ownerWindow)}
    >
      {profile.cover(
        <AgentChatView
          backend={backend}
          sessionId={sessionId}
          chatInputId={chatInputId}
          manager={manager}
          plugin={plugin}
          customAgents={customAgents}
          hiddenAgentChats={hiddenAgentChats}
          onSaveChat={onSaveChat}
          updateUserMessageHistory={updateUserMessageHistory}
          container={rootEl}
          history={history}
          teammates={teammates}
          openProfile={profile.open}
          project={project.project}
          projectFolderPath={project.folderPath}
          projectMissing={false}
          controls={NO_HISTORY_CONTROLS}
          dropOverlayOnInputOnly={false}
          composerClassName="tw-mx-2 tw-mb-2"
          aboveChat={<ReleaseUpdate currentVersion={plugin.manifest.version} visible={isLanding} />}
          startScreen={EMPTY_HOME}
        />
      )}
    </CopilotHomeFrame>
  );
}

export const CopilotHome: React.FC<CopilotHomeProps> = (props) => {
  const { CustomAgentsProvider } = props.features;
  return (
    <ChatInputProvider>
      <CustomAgentsProvider value={props.customAgents}>
        <CopilotHomeInternal {...props} />
      </CustomAgentsProvider>
    </ChatInputProvider>
  );
};
