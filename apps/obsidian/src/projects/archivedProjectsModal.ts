import type { ProjectConfig } from "@/aiParams";
import { ReactModal } from "@/components/modals/ReactModal";
import { logError } from "@/logger";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { useArchivedProjects } from "@/projects/state";
import { ArchivedProjectsList } from "@/projects/ui/ArchivedProjectsList";
import { App, Notice } from "obsidian";
import { createElement, type ReactElement } from "react";

async function unarchive(app: App, project: ProjectConfig): Promise<void> {
  try {
    await ProjectFileManager.getInstance(app).setProjectArchived(project.id, false);
  } catch (e) {
    logError("[Projects] unarchive project failed", e);
    new Notice(`Failed to unarchive project "${project.name}".`);
  }
}

function ArchivedProjects({ app }: { app: App }): ReactElement {
  return createElement(ArchivedProjectsList, {
    projects: useArchivedProjects(),
    onUnarchive: (project) => void unarchive(app, project),
  });
}

export class ArchivedProjectsModal extends ReactModal {
  constructor(
    app: App,
    private readonly onClosed: () => void
  ) {
    super(app, "Archived projects");
  }

  onClose(): void {
    super.onClose();
    this.onClosed();
  }

  protected renderContent(): ReactElement {
    return createElement(ArchivedProjects, { app: this.app });
  }
}
