import { useIsNavigatorEnabled } from "@/agentMode/navigator/navigatorEntitlement";
import { openNavigatorWhenUnlocked } from "@/agentMode/navigator/openSessionsSidebar";
import { NavigatorBlockedNotice } from "@/agentMode/navigator/ui/NavigatorUpsell";
import { SessionsSidebar } from "@/agentMode/navigator/ui/SessionsSidebar";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import type CopilotPlugin from "@/main";
import { mountPluginViewRoot, type PluginViewRootHandle } from "@/utils/react/mountPluginViewRoot";
import { ItemView, WorkspaceLeaf } from "obsidian";
import * as React from "react";

interface PreviewSessionsSidebarProps extends React.ComponentProps<typeof SessionsSidebar> {
  onClose: () => void;
}

function PreviewSessionsSidebar({ onClose, ...props }: PreviewSessionsSidebarProps) {
  // Unknown preview access (undefined) keeps the list, so a Supporter's Navigator never flashes the notice at startup.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/819
  const blocked = useIsNavigatorEnabled() === false;
  React.useEffect(() => {
    if (blocked) openNavigatorWhenUnlocked(props.plugin);
  }, [blocked, props.plugin]);
  return blocked ? <NavigatorBlockedNotice onClose={onClose} /> : <SessionsSidebar {...props} />;
}

export default class SessionsSidebarView extends ItemView {
  private viewRoot: PluginViewRootHandle | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: CopilotPlugin,
    private readonly customAgents: CustomAgentStore | undefined
  ) {
    super(leaf);
  }

  getViewType(): string {
    return SESSIONS_SIDEBAR_VIEWTYPE;
  }

  getIcon(): string {
    return "panel-left";
  }

  getDisplayText(): string {
    return "Copilot Navigator";
  }

  async onOpen(): Promise<void> {
    this.viewRoot = mountPluginViewRoot(this.containerEl, this.app, () => this.renderTree());
  }

  private renderTree(): React.ReactNode {
    const manager = this.plugin.agentSessionManager;
    const view = this.plugin.agentDesktopView;
    return manager && view ? (
      <PreviewSessionsSidebar
        manager={manager}
        view={view}
        plugin={this.plugin}
        customAgents={this.customAgents}
        onClose={() => this.leaf.detach()}
      />
    ) : null;
  }

  async onClose(): Promise<void> {
    this.viewRoot?.unmount();
    this.viewRoot = null;
  }
}
