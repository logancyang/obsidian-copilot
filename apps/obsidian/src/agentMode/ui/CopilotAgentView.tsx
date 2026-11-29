import { AgentModeChat } from "@/agentMode/ui/AgentModeChat";
import type { ToolCardKind } from "@/agentMode/ui/activityGroups";
import { ToolCardKindsContext } from "@/agentMode/ui/toolCardKinds";
import type { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { attachChatViewLayoutObservers } from "@/components/chat-components/attachChatViewLayoutObservers";
import { CHAT_AGENT_VIEWTYPE, COPILOT_AGENT_ICON_ID } from "@/constants";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import CopilotPlugin from "@/main";
import { registerActiveLeafChangeBridge } from "@/utils/registerActiveLeafChangeBridge";
import { mountPluginViewRoot, type PluginViewRootHandle } from "@/utils/react/mountPluginViewRoot";
import * as Tooltip from "@radix-ui/react-tooltip";
import { ItemView, WorkspaceLeaf } from "obsidian";
import * as React from "react";

export default class CopilotAgentView extends ItemView {
  private viewRoot: PluginViewRootHandle | null = null;
  private handleSaveAsNote: (() => Promise<void>) | null = null;
  private disposeLayoutObservers: (() => void) | null = null;
  eventTarget: ChatViewEventTarget;

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: CopilotPlugin,
    private readonly customAgents: CustomAgentStore | undefined,
    private readonly hiddenAgentChats: HiddenAgentChats | undefined,
    private readonly toolCardKinds: readonly ToolCardKind[]
  ) {
    super(leaf);
    this.app = plugin.app;
    this.eventTarget = new ChatViewEventTarget();
    this.plugin = plugin;
  }

  getViewType(): string {
    return CHAT_AGENT_VIEWTYPE;
  }

  getIcon(): string {
    return COPILOT_AGENT_ICON_ID;
  }

  getTitle(): string {
    return "Copilot Chat";
  }

  getDisplayText(): string {
    return "Copilot Chat";
  }

  async onOpen(): Promise<void> {
    this.viewRoot = mountPluginViewRoot(this.containerEl, this.app, () => this.renderTree());

    const observers = attachChatViewLayoutObservers(this.containerEl);
    this.disposeLayoutObservers = observers.dispose;

    registerActiveLeafChangeBridge(this, this.eventTarget);

    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        window.requestAnimationFrame(() => observers.rebindDrawerObserver());
      })
    );
  }

  private renderTree(): React.ReactNode {
    return (
      <EventTargetContext.Provider value={this.eventTarget}>
        <Tooltip.Provider delayDuration={0}>
          <ToolCardKindsContext.Provider value={this.toolCardKinds}>
            <AgentModeChat
              plugin={this.plugin}
              customAgents={this.customAgents}
              hiddenAgentChats={this.hiddenAgentChats}
              onSaveChat={(fn) => {
                this.handleSaveAsNote = fn;
              }}
              updateUserMessageHistory={(msg) => this.plugin.updateUserMessageHistory(msg)}
            />
          </ToolCardKindsContext.Provider>
        </Tooltip.Provider>
      </EventTargetContext.Provider>
    );
  }

  async saveChat(): Promise<void> {
    if (this.handleSaveAsNote) {
      await this.handleSaveAsNote();
    }
  }

  updateView(): void {
    this.viewRoot?.rerender();
  }

  async onClose(): Promise<void> {
    this.disposeLayoutObservers?.();
    this.disposeLayoutObservers = null;

    this.viewRoot?.unmount();
    this.viewRoot = null;
  }
}
