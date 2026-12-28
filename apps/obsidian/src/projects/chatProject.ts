import type { ProjectConfig } from "@/aiParams";
import { getProjectFolderPath } from "@/projects/projectPaths";
import { getCachedProjectRecordById, useProjects } from "@/projects/state";

export interface ChatProject {
  project: ProjectConfig | undefined;
  folderPath: string | undefined;
}

const NO_PROJECT: ChatProject = Object.freeze({ project: undefined, folderPath: undefined });

export function useChatProject(projectId: string): ChatProject {
  const project = useProjects().find((p) => p.id === projectId);
  const record = project && getCachedProjectRecordById(projectId);
  return project && record
    ? { project, folderPath: getProjectFolderPath(record.folderName) }
    : NO_PROJECT;
}
