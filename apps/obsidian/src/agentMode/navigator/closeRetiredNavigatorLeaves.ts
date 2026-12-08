import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import type { Workspace } from "obsidian";

// The Navigator lives in Copilot Chat now, so a docked Navigator tab a saved workspace restores is closed.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
export function closeRetiredNavigatorLeaves(workspace: Workspace): void {
  workspace.onLayoutReady(() => workspace.detachLeavesOfType(SESSIONS_SIDEBAR_VIEWTYPE));
}
