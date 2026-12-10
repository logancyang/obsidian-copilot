import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import type { Workspace } from "obsidian";

// A Copilot Navigator tab that a workspace saved by an older Copilot restores has no view to show, so it is closed.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1133
export function closeRetiredNavigatorLeaves(workspace: Workspace): void {
  workspace.onLayoutReady(() => workspace.detachLeavesOfType(SESSIONS_SIDEBAR_VIEWTYPE));
}
