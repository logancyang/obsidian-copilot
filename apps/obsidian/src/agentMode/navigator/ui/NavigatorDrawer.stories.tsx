import {
  NavigatorDrawerFrame,
  NavigatorUpsellPanel,
} from "@/agentMode/navigator/ui/NavigatorDrawer";
import { SessionsSidebarPanel } from "@/agentMode/navigator/ui/SessionsSidebarPanel";
import {
  inertChatActions,
  sidebarChat,
  sidebarProject,
} from "@/agentMode/navigator/ui/testing/sessionsSidebarFixtures";
import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";

interface DrawerInPaneProps {
  upsell?: boolean;
}

const none: ReadonlySet<string> = new Set();
const noop = (): void => {};

const items = [
  sidebarChat("chats/pinned.md", "Weekly review template", 600, { pinnedAt: 2 }),
  sidebarChat("chats/garden-1.md", "Plan the spring beds", 30, { projectId: "garden" }),
  sidebarChat("chats/recent-1.md", "Summarize the Q3 interview notes", 5),
  sidebarChat("chats/recent-2.md", "Draft the release announcement", 120),
];

function DrawerInPane({ upsell = false }: DrawerInPaneProps): React.ReactElement {
  return (
    <div className="tw-flex tw-h-[560px] tw-w-full tw-flex-col">
      <AgentChatHeader onOpenSettings={noop} navigatorOpen onToggleNavigator={noop} />
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-gap-2 tw-p-3">
        <div className="tw-text-ui-small tw-text-muted">Summarize the Q3 interview notes</div>
        <div className="tw-text-sm">
          The interviews agree on one thing: onboarding takes too long. Three of five people gave up
          before their first chat.
        </div>
        <NavigatorDrawerFrame onClose={noop}>
          {() =>
            upsell ? (
              <NavigatorUpsellPanel onClose={noop} />
            ) : (
              <SessionsSidebarPanel
                items={items}
                projects={[sidebarProject("garden", "Garden plans")]}
                expandedProjectIds={new Set(["garden"])}
                projectOrder={none}
                activeProjectId=""
                activeChatIds={new Set(["chats/recent-1.md"])}
                runningChatIds={new Set(["chats/recent-1.md"])}
                waitingChatIds={none}
                attentionChatIds={none}
                openChatIds={new Set(["chats/recent-1.md"])}
                collapsedGroups={none}
                onToggleGroup={noop}
                actions={inertChatActions({ onCloseSession: async () => {} })}
                onNewChat={noop}
                onOpenChat={noop}
                onToggleProject={noop}
                onReorderProjects={noop}
                onOpenProject={noop}
                onCreateProject={async () => {}}
                onProjectDeleted={noop}
                onViewArchived={noop}
                onClose={noop}
              />
            )
          }
        </NavigatorDrawerFrame>
      </div>
    </div>
  );
}

const meta = {
  title: "Agent Mode/Navigator Drawer",
  component: DrawerInPane,
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<DrawerInPaneProps>;
export default meta;

export const BesideTheChat: StoryObj<DrawerInPaneProps> = {};

export const SupporterUpsell: StoryObj<DrawerInPaneProps> = {
  args: { upsell: true },
};
