import {
  AgentChatView,
  type AgentChatViewControls,
  type AgentChatViewProps,
} from "@/agentMode/ui/AgentChatView";
import { CopilotHomeFrame, CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
import {
  useAgentHistoryControls,
  type AgentHistoryControls,
} from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { ChatInputProvider, useChatInput } from "@/context/ChatInputContext";
import React, { useEffect, useRef, useState } from "react";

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
  }) => {
    agent: object | null;
    open: (slug: string) => void;
    cover: (chat: React.ReactNode) => React.ReactNode;
  };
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
const GREETING = <CopilotHomeGreeting />;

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
  // The home can render on its own before the view hands it the chat just made active, still empty while it loads, so it
  // reads the chat it was handed; one that has closed since is no home, or the home's picks would apply to a dead chat.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  const isLanding = manager.getSession(sessionId)?.hasUserVisibleMessages() === false;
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
  const { focusInput } = useChatInput();
  const profileOpen = profile.agent !== null;
  const profileWasOpen = useRef(profileOpen);
  // A profile that closes on its own, as when its teammate is deleted from it, takes the focused control with it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  useEffect(() => {
    if (profileWasOpen.current && !profileOpen) focusInput();
    profileWasOpen.current = profileOpen;
  }, [profileOpen, focusInput]);

  return (
    <CopilotHomeFrame
      showTopLine={isLanding}
      rootRef={setRootEl}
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
          startScreen={GREETING}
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
