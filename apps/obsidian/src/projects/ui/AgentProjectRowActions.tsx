import { ProjectConfig } from "@/aiParams";
import { EditProjectModal } from "@/projects/ui/EditProjectModal";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { logError } from "@/logger";
import { getProjectFolderPath } from "@/projects/projectPaths";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { getCachedProjectRecordById } from "@/projects/state";
import { App, Notice, TFolder } from "obsidian";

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

interface ProjectRowActionsProps {
  app: App;
  project: ProjectConfig;
}

export function projectRowActions({ app, project }: ProjectRowActionsProps) {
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
