import { AgentModeChat } from "@/agentMode/ui/AgentModeChat";
import { ChatCardSlotsContext, type ChatCardSlot } from "@/agentMode/ui/chatCards";
import { MessageRowKindsContext, type MessageRowKind } from "@/agentMode/ui/messageRowKinds";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { TabFaceContext, type TabFace } from "@/agentMode/ui/tabFaces";
import {
  TaskOutputReaderContext,
  type TaskOutputReader,
} from "@/agentMode/ui/hooks/useTaskOutputTail";
import type { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { attachChatViewLayoutObservers } from "@/components/chat-components/attachChatViewLayoutObservers";
import { CHAT_AGENT_VIEWTYPE, COPILOT_AGENT_ICON_ID } from "@/constants";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import CopilotPlugin from "@/main";
import { registerActiveLeafChangeBridge } from "@/utils/registerActiveLeafChangeBridge";
import { mountPluginViewRoot, type PluginViewRootHandle } from "@/utils/react/mountPluginViewRoot";
import type { LiveChatClient } from "@/agentMode/session/types";
import * as Tooltip from "@radix-ui/react-tooltip";
import { ItemView, WorkspaceLeaf } from "obsidian";
import * as React from "react";

export interface AgentViewParts {
  chatCardSlots: readonly ChatCardSlot<unknown>[];
  messageRowKinds: readonly MessageRowKind<unknown>[];
  tabFace: TabFace;
  createTaskOutputReader: () => TaskOutputReader;
}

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
    private readonly sessionClient: LiveChatClient,
    private readonly parts: AgentViewParts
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
        <SessionClientContext.Provider value={this.sessionClient}>
          <ChatCardSlotsContext.Provider value={this.parts.chatCardSlots}>
            <MessageRowKindsContext.Provider value={this.parts.messageRowKinds}>
              <TabFaceContext.Provider value={this.parts.tabFace}>
                <TaskOutputReaderContext.Provider value={this.parts.createTaskOutputReader}>
                  <Tooltip.Provider delayDuration={0}>
                    <AgentModeChat
                      plugin={this.plugin}
                      customAgents={this.customAgents}
                      hiddenAgentChats={this.hiddenAgentChats}
                      onSaveChat={(fn) => {
                        this.handleSaveAsNote = fn;
                      }}
                      updateUserMessageHistory={(msg) => this.plugin.updateUserMessageHistory(msg)}
                    />
                  </Tooltip.Provider>
                </TaskOutputReaderContext.Provider>
              </TabFaceContext.Provider>
            </MessageRowKindsContext.Provider>
          </ChatCardSlotsContext.Provider>
        </SessionClientContext.Provider>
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
