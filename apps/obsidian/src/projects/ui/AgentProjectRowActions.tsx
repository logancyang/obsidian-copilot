import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { ProjectConfig } from "@/aiParams";
import { EditProjectModal } from "@/projects/ui/EditProjectModal";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { Button } from "@/components/ui/button";
import { logError } from "@/logger";
import { getProjectFolderPath } from "@/projects/projectPaths";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { getCachedProjectRecordById } from "@/projects/state";
import { Archive, FolderSearch, Pencil, Trash2 } from "lucide-react";
import { App, Notice, TFolder } from "obsidian";
import React, { memo } from "react";

export function revealProjectFolder(app: App, project: ProjectConfig): void {
  const record = getCachedProjectRecordById(project.id);
  const folderPath = record ? getProjectFolderPath(record.folderName) : null;
  const folder = folderPath ? app.vault.getAbstractFileByPath(folderPath) : null;
  if (folder instanceof TFolder) {
    const fileExplorer = (
      app as unknown as {
        internalPlugins?: {
          getPluginById?: (
            id: string
          ) =>
            | { enabled?: boolean; instance?: { revealInFolder?: (folder: TFolder) => void } }
            | undefined;
        };
      }
    ).internalPlugins?.getPluginById?.("file-explorer");
    if (fileExplorer?.enabled && fileExplorer.instance?.revealInFolder) {
      fileExplorer.instance.revealInFolder(folder);
      return;
    }
  }
  new Notice(`Can't reveal "${project.name}" — its folder isn't visible in the file explorer.`);
}

export function leaveDeletedProject(
  manager: Pick<AgentSessionManager, "getActiveProjectId" | "exitProject">,
  deletedId: string
): void {
  if (manager.getActiveProjectId() !== deletedId) return;
  manager.exitProject().catch((e) => logError("[AgentMode] exit after delete failed", e));
}

export interface ProjectNavigation {
  goHome: () => void;
  openProjectHome: () => void;
  enterProject: (project: ProjectConfig) => void;
}

export function projectNavigation(
  manager: Pick<
    AgentSessionManager,
    "openGlobalLanding" | "openProjectLanding" | "getActiveProjectId" | "enterProject"
  >
): ProjectNavigation {
  return {
    // Home promises the start screen, so it never brings back a chat left open outside the project.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1087
    goHome: () => {
      manager.openGlobalLanding().catch((e) => {
        logError("[AgentMode] go home failed", e);
        new Notice("Failed to leave project. Please try again.");
      });
    },
    openProjectHome: () => {
      manager.openProjectLanding(manager.getActiveProjectId()).catch((e) => {
        logError("[AgentMode] open project home failed", e);
        new Notice("Failed to open project. Please try again.");
      });
    },
    enterProject: (project) => {
      manager.enterProject(project.id).catch((e) => {
        logError("[AgentMode] enter project failed", e);
        new Notice("Failed to open project. Please try again.");
      });
    },
  };
}

export interface AgentProjectRowActionsProps {
  app: App;
  project: ProjectConfig;
  onDeleted?: (projectId: string) => void;
}

export function projectRowActions({ app, project, onDeleted }: AgentProjectRowActionsProps) {
  const edit = () => {
    new EditProjectModal(
      app,
      async (next) => {
        await ProjectFileManager.getInstance(app).updateProject(project.id, next);
      },
      project
    ).open();
  };

  const archive = async () => {
    try {
      await ProjectFileManager.getInstance(app).setProjectArchived(project.id, true);
    } catch (e) {
      logError("[AgentProjectRowActions] archive project failed", e);
      new Notice(`Failed to archive project "${project.name}".`);
    }
  };

  const remove = () => {
    new ConfirmModal(
      app,
      async () => {
        try {
          await ProjectFileManager.getInstance(app).deleteProject(project.id);
          onDeleted?.(project.id);
        } catch (e) {
          logError("[AgentProjectRowActions] deleteProject failed", e);
          new Notice(`Failed to delete project "${project.name}".`);
        }
      },
      `Delete project "${project.name}"? This removes its configuration; your notes stay in the vault.`,
      "Delete project",
      "Delete",
      "Cancel"
    ).open();
  };

  return { edit, archive, remove, reveal: () => revealProjectFolder(app, project) };
}

export const AgentProjectRowActions = memo(
  (props: AgentProjectRowActionsProps): React.ReactElement => {
    const { project } = props;
    const { edit, archive, remove, reveal } = projectRowActions(props);

    return (
      <div className="tw-flex tw-items-center tw-gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Reveal ${project.name} in vault`}
          className="tw-size-5 tw-p-0"
          onClick={(e) => {
            e.stopPropagation();
            reveal();
          }}
        >
          <FolderSearch className="tw-size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Edit project ${project.name}`}
          className="tw-size-5 tw-p-0"
          onClick={(e) => {
            e.stopPropagation();
            edit();
          }}
        >
          <Pencil className="tw-size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Archive project ${project.name}`}
          className="tw-size-5 tw-p-0"
          onClick={(e) => {
            e.stopPropagation();
            void archive();
          }}
        >
          <Archive className="tw-size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Delete project ${project.name}`}
          className="tw-size-5 tw-p-0 tw-text-error hover:tw-text-error"
          onClick={(e) => {
            e.stopPropagation();
            remove();
          }}
        >
          <Trash2 className="tw-size-3.5" />
        </Button>
      </div>
    );
  }
);

AgentProjectRowActions.displayName = "AgentProjectRowActions";
