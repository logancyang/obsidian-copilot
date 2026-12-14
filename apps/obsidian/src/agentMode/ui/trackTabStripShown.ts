import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { CHAT_AGENT_VIEWTYPE } from "@/constants";
import type { Plugin } from "obsidian";

interface HomeLayout {
  isNewHome(): boolean;
  subscribe(listener: () => void): () => void;
}

export function trackTabStripShown(
  plugin: Plugin,
  manager: Pick<AgentSessionManager, "setTabStrip">,
  homeLayout: HomeLayout
): void {
  const { app } = plugin;
  // The tab strip holds its chats while any Agent Chat leaf is open; a React mount would let go whenever Agent Chat briefly shows a setup screen or moves to another window.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/849
  const sync = () => {
    if (homeLayout.isNewHome()) return manager.setTabStrip("none");
    const open = app.workspace.getLeavesOfType(CHAT_AGENT_VIEWTYPE).length > 0;
    manager.setTabStrip(open ? "shown" : "hidden");
  };
  plugin.registerEvent(app.workspace.on("layout-change", sync));
  plugin.register(homeLayout.subscribe(sync));
  app.workspace.onLayoutReady(sync);
}
